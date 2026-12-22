'use client'

import { useState, useRef, useEffect } from 'react'
import { X, AlertTriangle, Lock, Eye, EyeOff } from 'lucide-react'
import { getCriticalReason } from '@/lib/critical-commands'

interface CriticalCommandDialogProps {
  command: string
  onConfirm: () => void
  onCancel: () => void
}

export default function CriticalCommandDialog({ 
  command, 
  onConfirm, 
  onCancel 
}: CriticalCommandDialogProps) {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Focus password input when dialog opens
    inputRef.current?.focus()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!password.trim()) {
      setError('Bitte geben Sie Ihr Passwort ein')
      return
    }

    setVerifying(true)
    setError(null)

    try {
      // Verifiziere Passwort über die API
      const res = await fetch('/api/auth/step-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      })

      if (res.ok) {
        onConfirm()
      } else {
        const data = await res.json()
        setError(data.error || 'Falsches Passwort')
        setPassword('')
        inputRef.current?.focus()
      }
    } catch (err) {
      setError('Verbindungsfehler. Bitte versuchen Sie es erneut.')
    } finally {
      setVerifying(false)
    }
  }

  const criticalReason = getCriticalReason(command)

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="relative max-w-lg w-full rounded-xl border border-amber-500/50 bg-[#0d141b] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-500/30 bg-amber-500/10">
          <div className="flex items-center gap-3">
            <div className="bg-amber-500/20 border border-amber-400/40 rounded-full p-2">
              <AlertTriangle className="h-5 w-5 text-amber-300" />
            </div>
            <h3 className="text-lg font-semibold text-amber-100">
              Kritischer Befehl
            </h3>
          </div>
          <button
            onClick={onCancel}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="h-5 w-5 text-slate-400 hover:text-white" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Warning Message */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
            <p className="text-sm text-amber-100 mb-2">
              <strong>Warnung:</strong> Sie sind dabei, einen kritischen Befehl auszuführen.
            </p>
            <p className="text-xs text-amber-200/80">
              Grund: <span className="font-medium">{criticalReason}</span>
            </p>
          </div>

          {/* Command Preview */}
          <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-700">
            <p className="text-xs text-slate-400 mb-2">Befehl:</p>
            <code className="text-sm font-mono text-rose-300 break-all">
              {command}
            </code>
          </div>

          {/* Password Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-white mb-2">
                <Lock className="h-4 w-4 text-slate-400" />
                Passwort zur Bestätigung
              </label>
              <div className="relative">
                <input
                  ref={inputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setError(null)
                  }}
                  placeholder="Geben Sie Ihr Passwort ein"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/50 px-4 py-3 pr-12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50"
                  disabled={verifying}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {error && (
                <p className="mt-2 text-sm text-rose-400">{error}</p>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 px-4 py-3 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors"
                disabled={verifying}
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={verifying || !password.trim()}
                className="flex-1 px-4 py-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {verifying ? (
                  <>
                    <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Prüfe...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Befehl ausführen
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
