'use client'

import { useState, useEffect, useRef } from 'react'
import { X, Copy, Check, Terminal, Monitor } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface AddAgentModalProps {
  onClose: () => void
}

type PlatformTab = 'linux' | 'windows'

export default function AddAgentModal({ onClose }: AddAgentModalProps) {
  const t = useTranslations('addAgentModal')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // null = still loading, so that no wrong command is ever shown
  const [serverUrl, setServerUrl] = useState<string | null>(null)
  const [platform, setPlatform] = useState<PlatformTab>('linux')

  useEffect(() => {
    const loadServerInfo = async () => {
      let url = window.location.origin
      try {
        const res = await fetch('/api/server-info')
        if (!res.ok) throw new Error(`server-info responded with ${res.status}`)
        const data: { url?: unknown } = await res.json()
        if (typeof data.url !== 'string' || !data.url.trim()) {
          throw new Error('server-info returned no url')
        }
        url = data.url.trim()
      } catch (error) {
        console.error('Failed to load server info:', error)
      }
      setServerUrl(url.replace(/\/+$/, ''))
    }
    loadServerInfo()
  }, [])

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    }
  }, [])

  const linuxOneLiner = `curl -fsSL ${serverUrl}/install-agent.sh | sudo bash`
  const windowsOneLiner = `irm ${serverUrl}/install-agent.ps1 | iex`
  const oneLiner = platform === 'windows' ? windowsOneLiner : linuxOneLiner
  const currentOneLiner = serverUrl === null ? null : oneLiner

  // The port note names port 3000, so only show it if the agent really uses that port
  const usesDefaultPort = serverUrl !== null && /:3000(\/|$)/.test(serverUrl)

  const markCopied = (key: string) => {
    if (copyTimer.current) clearTimeout(copyTimer.current)
    setCopiedKey(key)
    copyTimer.current = setTimeout(() => setCopiedKey(null), 2000)
  }

  const copyToClipboard = async (key: string, text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
        markCopied(key)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = text
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        try {
          if (!document.execCommand('copy')) throw new Error('execCommand returned false')
          markCopied(key)
        } catch (err) {
          console.error('Fallback copy failed:', err)
          alert(t('copyFailed'))
        } finally {
          document.body.removeChild(textArea)
        }
      }
    } catch (err) {
      console.error('Failed to copy:', err)
      alert(t('copyFailed'))
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-[#0d141b] border border-slate-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="bg-cyan-600 p-2 rounded-lg">
              <Terminal className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">{t('title')}</h2>
              <p className="text-sm text-slate-400">{t('subtitle')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Platform Tabs */}
          <div className="flex space-x-2 mb-6">
            <button
              onClick={() => setPlatform('linux')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                platform === 'linux'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              <Terminal className="h-4 w-4" />
              <span>Linux</span>
            </button>
            <button
              onClick={() => setPlatform('windows')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                platform === 'windows'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              <Monitor className="h-4 w-4" />
              <span>Windows</span>
            </button>
          </div>

          {/* Quick Install */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-white mb-3">
              🚀 {t('quickInstall.title')}
            </h3>
            <p className="text-sm text-slate-400 mb-3">
              {platform === 'windows'
                ? t('quickInstall.descriptionWindows')
                : t('quickInstall.description')}
            </p>
            
            <div className="relative">
              <pre className="bg-[#0f161d] text-cyan-300 p-4 rounded-lg overflow-x-auto text-sm border border-slate-800">
                <code>{currentOneLiner ?? '…'}</code>
              </pre>
              <button
                onClick={() => {
                  if (currentOneLiner) copyToClipboard(platform, currentOneLiner)
                }}
                disabled={currentOneLiner === null}
                className="absolute top-2 right-2 p-2 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {copiedKey === platform ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-slate-300" />
                )}
              </button>
            </div>
          </div>

          {/* Important Notes */}
          <div className="p-4 bg-amber-900/20 border border-amber-700/50 rounded-lg">
            <h4 className="font-semibold text-amber-400 mb-2">⚠️ {t('notes.title')}</h4>
            <ul className="text-sm text-amber-300/80 space-y-1 list-disc list-inside">
              <li>{platform === 'windows' ? t('notes.runAsAdmin') : t('notes.root')}</li>
              <li>{t('notes.secret')}</li>
              <li>{t('notes.dashboard')}</li>
              {usesDefaultPort && <li>{t('notes.port')}</li>}
              {platform === 'windows' && (
                <li>{t('notes.windowsService')}</li>
              )}
            </ul>
          </div>

          {/* Windows Troubleshooting */}
          {platform === 'windows' && (
            <div className="mt-6 p-4 bg-slate-800/50 border border-slate-700 rounded-lg">
              <h4 className="font-semibold text-slate-200 mb-2">🔧 {t('troubleshooting.title')}</h4>
              <p className="text-sm text-slate-400 mb-3">{t('troubleshooting.description')}</p>
              
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-slate-400 mb-1">{t('troubleshooting.viewLogs')}</p>
                  <div className="relative">
                    <pre className="bg-[#0f161d] text-cyan-300 p-3 rounded text-xs border border-slate-700 overflow-x-auto">
                      <code>Get-Content C:\ProgramData\maintainer-agent\agent.log -Tail 50</code>
                    </pre>
                    <button
                      onClick={() => copyToClipboard('logs', 'Get-Content C:\\ProgramData\\maintainer-agent\\agent.log -Tail 50')}
                      className="absolute top-1 right-1 p-1.5 bg-slate-800 hover:bg-slate-700 rounded transition-colors"
                    >
                      {copiedKey === 'logs' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3 text-slate-300" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-slate-400 mb-1">{t('troubleshooting.checkService')}</p>
                  <div className="relative">
                    <pre className="bg-[#0f161d] text-cyan-300 p-3 rounded text-xs border border-slate-700 overflow-x-auto">
                      <code>Get-Service MaintainerAgent</code>
                    </pre>
                    <button
                      onClick={() => copyToClipboard('service', 'Get-Service MaintainerAgent')}
                      className="absolute top-1 right-1 p-1.5 bg-slate-800 hover:bg-slate-700 rounded transition-colors"
                    >
                      {copiedKey === 'service' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3 text-slate-300" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-300 hover:bg-slate-800 rounded-lg transition-colors"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  )
}
