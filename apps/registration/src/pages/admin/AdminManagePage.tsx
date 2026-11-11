import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast, Button, TextField, Dialog } from 'trust-ui-react'
import {
  getAdmins,
  addAdmin,
  removeAdmin,
  LastAdminError,
  type AdminEntry
} from '../../services/admins'
import Spinner from '../../components/ui/Spinner'
import AdminNavbar from '../../components/admin/AdminNavbar'

function AdminManagePage(): React.ReactElement {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [admins, setAdmins] = useState<AdminEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [adding, setAdding] = useState(false)
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null)

  const load = async () => {
    try {
      const list = await getAdmins()
      setAdmins(list)
    } catch {
      toast({ message: t('adminManage.loadFailed'), variant: 'danger' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    setAdding(true)
    try {
      await addAdmin(email)
      setEmail('')
      await load()
      toast({ message: t('adminManage.added'), variant: 'success' })
    } catch {
      toast({ message: t('adminManage.addFailed'), variant: 'danger' })
    } finally {
      setAdding(false)
    }
  }

  const handleRemove = (adminEmail: string) => {
    setConfirmRemoveEmail(adminEmail)
  }

  const handleConfirmRemove = async () => {
    if (!confirmRemoveEmail) return
    const emailToRemove = confirmRemoveEmail
    setConfirmRemoveEmail(null)
    try {
      await removeAdmin(emailToRemove)
      await load()
      toast({ message: t('adminManage.removed'), variant: 'success' })
    } catch (err) {
      toast({
        message:
          err instanceof LastAdminError
            ? t('adminManage.lastAdmin')
            : t('adminManage.removeFailed'),
        variant: 'danger'
      })
    }
  }

  if (loading) return <Spinner />

  return (
    <div className="min-h-screen bg-gray-100">
      <AdminNavbar />

      <main className="max-w-lg mx-auto p-6 space-y-6">
        {/* Add admin */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">{t('adminManage.addTitle')}</h2>
          <form onSubmit={handleAdd} className="flex gap-3">
            <TextField
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('adminManage.emailPlaceholder')}
              className="flex-1"
            />
            <Button type="submit" disabled={adding || !email.trim()} loading={adding}>
              {adding ? t('common.loading') : t('adminManage.add')}
            </Button>
          </form>
          <p className="text-xs text-gray-400 mt-2">{t('adminManage.addHint')}</p>
        </div>

        {/* Admin list */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">
            {t('adminManage.listTitle')} ({admins.length})
          </h2>
          {admins.length === 0 ? (
            <p className="text-sm text-gray-400">{t('adminManage.noAdmins')}</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {admins.map((admin) => (
                <li key={admin.email} className="flex items-center justify-between py-2.5">
                  <span className="text-sm text-gray-700">{admin.email}</span>
                  <Button variant="danger" size="sm" onClick={() => handleRemove(admin.email)}>
                    {t('common.delete')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>

      <Dialog open={!!confirmRemoveEmail} onClose={() => setConfirmRemoveEmail(null)} size="sm">
        <Dialog.Title onClose={() => setConfirmRemoveEmail(null)}>
          {t('common.confirm')}
        </Dialog.Title>
        <Dialog.Content>
          <p className="text-sm text-gray-700">
            {t('adminManage.removeConfirm', { email: confirmRemoveEmail ?? '' })}
          </p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="ghost" onClick={() => setConfirmRemoveEmail(null)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={handleConfirmRemove}>
            {t('common.delete')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </div>
  )
}

export default AdminManagePage
