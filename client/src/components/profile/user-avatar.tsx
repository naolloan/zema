'use client'

import { useEffect, useState } from 'react'
import { UserCircle2 } from 'lucide-react'
import type { User } from '@/types'

interface UserAvatarProps {
  user: Pick<User, 'username' | 'displayName' | 'avatarUrl'>
  className?: string
  textClassName?: string
}

export function UserAvatar({ user, className = 'h-16 w-16', textClassName = 'text-xl' }: UserAvatarProps) {
  const [imageError, setImageError] = useState(false)
  const label = user.displayName || user.username

  useEffect(() => {
    setImageError(false)
  }, [user.avatarUrl])

  if (user.avatarUrl && !imageError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt={label}
        referrerPolicy="no-referrer"
        onError={() => setImageError(true)}
        className={`${className} rounded-full border border-white/15 object-cover shadow-[0_12px_36px_rgba(0,0,0,0.28)]`}
      />
    )
  }

  const initial = (label || '?').slice(0, 1).toUpperCase()

  return (
    <div
      aria-label={label}
      className={`${className} flex items-center justify-center rounded-full border border-white/15 bg-[#2c3440] font-bold text-[#cde] shadow-[0_12px_36px_rgba(0,0,0,0.28)]`}
    >
      {initial ? (
        <span className={textClassName}>{initial}</span>
      ) : (
        <UserCircle2 className={`h-[68%] w-[68%] ${textClassName}`} />
      )}
    </div>
  )
}
