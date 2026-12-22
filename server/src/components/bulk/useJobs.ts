'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRealtimeMessages } from '@/components/RealtimeProvider'
import { request } from '@/lib/request'
import { appendOutput, applyUpdate, isActive, mergeLoaded } from './progress'
import type { Job, JobDetail } from './types'

const FLUSH_MS = 150

const loadJob = (id: string) => request<{ job: JobDetail }>(`/api/jobs/${id}`).then((data) => data.job)

/** The list of jobs and the one that is open, kept up to date by the socket. */
export function useJobs() {
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [listFailed, setListFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<JobDetail | null>(null)
  const [detailFailed, setDetailFailed] = useState(false)
  const openRef = useRef<string | null>(null)
  const listRef = useRef<Job[] | null>(null)
  listRef.current = jobs
  const listRequest = useRef(0)
  const detailRequest = useRef(0)
  /** Output that is not on screen yet, by execution */
  const chunks = useRef(new Map<string, string>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const reloadList = useCallback(async () => {
    const current = ++listRequest.current
    setRefreshing(true)
    try {
      const data = await request<{ jobs: Job[] }>('/api/jobs')
      if (current !== listRequest.current) return
      setJobs(data.jobs)
      setListFailed(false)
    } catch {
      if (current === listRequest.current) setListFailed(true)
    } finally {
      if (current === listRequest.current) setRefreshing(false)
    }
  }, [])

  const reloadDetail = useCallback(async () => {
    const id = openRef.current
    if (!id) return
    const current = ++detailRequest.current
    try {
      const job = await loadJob(id)
      if (current !== detailRequest.current) return
      setDetail((old) => ({ ...job, executions: mergeLoaded(old?.id === job.id ? old.executions : [], job.executions) }))
      setDetailFailed(false)
      setJobs((list) => list && list.map((j) => (j.id === job.id ? { ...j, status: job.status } : j)))
    } catch {
      if (current === detailRequest.current) setDetailFailed(true)
    }
  }, [])

  const open = useCallback((id: string | null) => {
    openRef.current = id
    detailRequest.current += 1
    chunks.current.clear()
    setOpenId(id)
    setDetail(null)
    setDetailFailed(false)
    void reloadDetail()
  }, [reloadDetail])

  useEffect(() => {
    void reloadList()
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [reloadList])

  const flush = () => {
    timer.current = null
    const waiting = chunks.current
    chunks.current = new Map()
    setDetail((job) => job && { ...job, executions: appendOutput(job.executions, waiting) })
  }

  /** A job started elsewhere. Jobs of others are refused by the server and stay out. */
  const addJob = async (id: string) => {
    try {
      const job = await loadJob(id)
      setJobs((list) => (!list || list.some((j) => j.id === id) ? list : [job, ...list]))
    } catch {
      // not ours to see, or gone again
    }
  }

  useRealtimeMessages((data) => {
    if (data.type === 'job_updated') {
      if (!listRef.current?.some((job) => job.id === data.jobId)) void addJob(data.jobId)
      setJobs((list) => list && list.map((j) => (j.id === data.jobId ? { ...j, status: data.status } : j)))
      if (data.jobId !== openRef.current) return
      setDetail((job) => job && { ...job, status: data.status })
      // Stored output, skipped machines and the end time only come with the job
      if (!isActive(data.status)) void reloadDetail()
      return
    }
    if (data.jobId !== openRef.current) return
    if (data.type === 'job_execution_updated') {
      setDetail((job) => job && {
        ...job,
        executions: applyUpdate(job.executions, {
          executionId: data.executionId, status: data.status, exitCode: data.exitCode, error: data.error,
        }),
      })
    } else if (data.type === 'job_execution_output' && typeof data.output === 'string') {
      chunks.current.set(data.executionId, (chunks.current.get(data.executionId) ?? '') + data.output)
      timer.current ??= setTimeout(flush, FLUSH_MS)
    }
  }, () => {
    void reloadList()
    void reloadDetail()
  })

  const abort = useCallback(async (id: string) => {
    await request(`/api/jobs/${id}/abort`, { method: 'POST' })
    await Promise.all([reloadList(), reloadDetail()])
  }, [reloadList, reloadDetail])

  const remove = useCallback(async (id: string) => {
    await request(`/api/jobs/${id}`, { method: 'DELETE' })
    if (openRef.current === id) open(null)
    setJobs((list) => list && list.filter((j) => j.id !== id))
    void reloadList()
  }, [open, reloadList])

  return { jobs, listFailed, refreshing, reloadList, openId, detail, detailFailed, reloadDetail, open, abort, remove }
}
