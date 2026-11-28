'use client'

import Link from 'next/link'
import { Instagram, Twitter, Youtube, Music } from 'lucide-react'

const footerLinks = [
  { href: '/explore', label: 'About' },
  { href: '/profile', label: 'Pro' },
  { href: '/explore', label: 'News' },
  { href: '/explore', label: 'Apps' },
  { href: '/explore', label: 'Year in Review' },
  { href: '/explore', label: 'Gifts' },
  { href: '/explore', label: 'Help' },
  { href: '/explore', label: 'Terms' },
  { href: '/explore', label: 'API' },
  { href: '/explore', label: 'Contact' },
]

export function AppFooter() {
  return (
    <footer className="relative z-10 bg-[#14181c] border-t border-white/10 pt-8 pb-12">
      <div className="mx-auto max-w-[950px] px-4 sm:px-6">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          {/* Navigation Links */}
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-[#9ab]">
            {footerLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="transition hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Social Icons */}
          <div className="flex items-center gap-4 text-[#9ab]">
            <a href="https://twitter.com" target="_blank" rel="noreferrer" className="transition hover:text-white">
              <Twitter className="h-4 w-4" />
            </a>
            <a href="https://instagram.com" target="_blank" rel="noreferrer" className="transition hover:text-white">
              <Instagram className="h-4 w-4" />
            </a>
            <a href="https://youtube.com" target="_blank" rel="noreferrer" className="transition hover:text-white">
              <Youtube className="h-4 w-4" />
            </a>
            <a href="https://tiktok.com" target="_blank" rel="noreferrer" className="transition hover:text-white">
              <Music className="h-4 w-4" />
            </a>
          </div>
        </div>

        {/* Copyright & Subtitle Line */}
        <div className="mt-6 flex flex-col gap-2 border-t border-white/5 pt-4 text-[11px] text-[#678] sm:flex-row sm:items-center sm:justify-between">
          <p>© Zeማa Limited. Made for music lovers in Ethiopia and worldwide.</p>
          <p className="text-[10px] uppercase tracking-wider text-[#678]">
            DATA FROM SPOTIFY & MUSICBRAINZ
          </p>
        </div>
      </div>
    </footer>
  )
}
