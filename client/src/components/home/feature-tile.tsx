'use client'

import Link from 'next/link'
import { useState } from 'react'

interface FeatureTileProps {
  href: string
  hoverBg: string
  text: string
  children: React.ReactNode
}

export function FeatureTile({ href, hoverBg, text, children }: FeatureTileProps) {
  const [hovered, setHovered] = useState(false)

  return (
    <Link
      href={href}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ backgroundColor: hovered ? hoverBg : '#44586b' }}
      className="group flex min-h-[102px] items-start gap-[18px] rounded-[3px] px-[22px] py-[18px] transition-colors duration-200"
    >
      {children}
      <p className="text-[14px] leading-[1.45] text-[#e1edf8] transition-colors duration-200 group-hover:text-white">
        {text}
      </p>
    </Link>
  )
}
