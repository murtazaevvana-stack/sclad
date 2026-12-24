import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { LiquidNeonCursor } from '@/components/rainbow-cursor'
import './globals.css'

export const metadata: Metadata = {
  title: 'Складской кабинет',
  description: 'Личный кабинет контроля складов, материалов и транспорта.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
  icons: {
    icon: [{ url: '/icon.svg?v=2', type: 'image/svg+xml' }],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ru" className="bg-background">
      <body className="antialiased">
        {children}
        <LiquidNeonCursor />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
