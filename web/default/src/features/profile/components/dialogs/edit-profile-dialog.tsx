/*
Copyright (C) 2023-2026 智企惠

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact abovetigers@qq.com
*/
import { useRef, useState } from 'react'
import { Camera, Loader2, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthStore } from '@/stores/auth-store'
import { deleteAvatar, updateUserProfile, uploadAvatar } from '../../api'

// ============================================================================
// Edit Profile Dialog Component
// ============================================================================

interface EditProfileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentDisplayName?: string
  currentUsername?: string
  currentAvatar?: string
  onSuccess: () => void
  onAvatarUpdated?: () => void
}

export function EditProfileDialog({
  open,
  onOpenChange,
  currentDisplayName,
  currentUsername,
  currentAvatar,
  onSuccess,
  onAvatarUpdated,
}: EditProfileDialogProps) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [displayName, setDisplayName] = useState(currentDisplayName || '')
  const [avatarUrl, setAvatarUrl] = useState(currentAvatar || '')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const currentUser = useAuthStore((state) => state.auth.user)
  const setUser = useAuthStore((state) => state.auth.setUser)

  // Sync with props when dialog opens
  const handleOpenChange = (newOpen: boolean) => {
    if (!loading) {
      onOpenChange(newOpen)
      if (newOpen) {
        setDisplayName(currentDisplayName || '')
        setAvatarUrl(currentAvatar || '')
      }
    }
  }

  const handleSave = async () => {
    if (!displayName.trim()) {
      toast.error(t('Display name cannot be empty'))
      return
    }

    try {
      setLoading(true)
      const response = await updateUserProfile({
        display_name: displayName.trim(),
      })

      if (response.success) {
        toast.success(t('Profile updated successfully!'))
        onOpenChange(false)
        onSuccess()
      } else {
        toast.error(response.message || t('Failed to update profile'))
      }
    } catch {
      toast.error(t('Failed to update profile'))
    } finally {
      setLoading(false)
    }
  }

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error(t('Unsupported image format'))
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t('Avatar file too large (max 2MB)'))
      return
    }
    try {
      setUploadingAvatar(true)
      const response = await uploadAvatar(file)
      if (response.success && response.data?.url) {
        setAvatarUrl(response.data.url)
        if (currentUser) {
          setUser({ ...currentUser, avatar: response.data.url })
        }
        toast.success(t('Avatar uploaded successfully'))
        onAvatarUpdated?.()
      } else {
        toast.error(response.message || t('Failed to upload avatar'))
      }
    } catch {
      toast.error(t('Failed to upload avatar'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleRemoveAvatar = async () => {
    try {
      setUploadingAvatar(true)
      const response = await deleteAvatar()
      if (response.success) {
        setAvatarUrl('')
        if (currentUser) {
          setUser({ ...currentUser, avatar: '' })
        }
        toast.success(t('Avatar removed'))
        onAvatarUpdated?.()
      } else {
        toast.error(response.message || t('Failed to remove avatar'))
      }
    } catch {
      toast.error(t('Failed to remove avatar'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{t('Edit Profile')}</DialogTitle>
          <DialogDescription>
            {t('Update your display name and public information.')}
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 py-4'>
          {/* Avatar */}
          <div className='space-y-2'>
            <Label>{t('Avatar')}</Label>
            <div className='flex items-center gap-3'>
              <Avatar className='h-12 w-12 rounded-xl'>
                {avatarUrl && <AvatarImage src={avatarUrl} className='rounded-xl' />}
                <AvatarFallback className='bg-primary/10 text-primary rounded-xl'>
                  {(displayName.trim() || currentUsername || '?').slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className='flex flex-wrap items-center gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {uploadingAvatar ? (
                    <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                  ) : (
                    <Camera className='mr-2 h-4 w-4' />
                  )}
                  {t('Upload Avatar')}
                </Button>
                {avatarUrl && (
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                  >
                    <Trash2 className='mr-2 h-4 w-4' />
                    {t('Remove Avatar')}
                  </Button>
                )}
              </div>
              <input
                ref={avatarInputRef}
                type='file'
                accept='image/jpeg,image/png,image/webp'
                className='hidden'
                onChange={handleAvatarChange}
              />
            </div>
            <p className='text-muted-foreground text-xs'>
              {t('JPG/PNG/WebP, max 2MB')}
            </p>
          </div>

          {/* Username (read-only) */}
          <div className='space-y-2'>
            <Label htmlFor='username'>{t('Username')}</Label>
            <Input
              id='username'
              value={currentUsername || ''}
              disabled
              className='bg-muted/50'
            />
            <p className='text-muted-foreground text-xs'>
              {t('Username cannot be changed')}
            </p>
          </div>

          {/* Display name (editable) */}
          <div className='space-y-2'>
            <Label htmlFor='display_name'>{t('Display Name')}</Label>
            <Input
              id='display_name'
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('Enter your display name')}
              disabled={loading}
              maxLength={50}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={() => handleOpenChange(false)}
            disabled={loading}
          >
            {t('Cancel')}
          </Button>
          <Button
            type='button'
            onClick={handleSave}
            disabled={loading || !displayName.trim()}
          >
            {loading && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
            {loading ? t('Saving...') : t('Save Changes')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================================
// Inline edit button for profile header
// ============================================================================

interface ProfileEditButtonProps {
  onClick: () => void
}

export function ProfileEditButton({ onClick }: ProfileEditButtonProps) {
  const { t } = useTranslation()
  return (
    <Button
      variant='ghost'
      size='icon'
      className='text-muted-foreground hover:text-foreground h-7 w-7 shrink-0 rounded-lg'
      onClick={onClick}
      aria-label={t('Edit Profile')}
    >
      <Pencil className='h-3.5 w-3.5' />
    </Button>
  )
}
