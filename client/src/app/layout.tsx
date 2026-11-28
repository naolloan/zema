import type { Metadata } from 'next'
import './globals.css'
import { SiteHeader } from '@/components/site-header'
import { AppFooter } from '@/components/app-footer'

export const metadata: Metadata = {
  title: 'Zeማa',
  description: 'Keep a listening diary, rate releases, write reviews, and make music lists.',
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#14181c] text-white antialiased">
        <div className="relative min-h-screen overflow-x-hidden bg-[#14181c]">
          <div className="relative z-10">
            <SiteHeader />
            {children}
            <AppFooter />
          </div>
        </div>
      </body>
    </html>
  )
}
