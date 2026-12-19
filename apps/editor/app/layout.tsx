import { registerBundledLocales } from '@aedifex/editor/locales'
import { Agentation } from 'agentation'
import { GeistPixelSquare } from 'geist/font/pixel'
import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
import { AEDIFEX_LOCALE_HEADER, resolveUiLocale } from '@/lib/ui-locale'
import { ClientBootstrap } from './client-bootstrap'
import './globals.css'

registerBundledLocales()

export const metadata: Metadata = {
  title: '绿构 · EcoSpace — 低碳建筑与生态空间 AI 3D 改造工坊',
  description:
    '面向乡村振兴与绿色低碳转型的交互式 3D 建筑与庭院生态改造平台，支持屋顶光伏、雨水集蓄、海绵庭院、爆炸分层、AI 助手与 Blender GLB 导出。',
}

const geistSans = localFont({
  src: './fonts/GeistVF.woff',
  variable: '--font-geist-sans',
})
const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-geist-mono',
})

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const enableDevDiagnostics =
    process.env.NODE_ENV === 'development' && process.env.AEDIFEX_DEV_DIAGNOSTICS === '1'
  const locale = resolveUiLocale((await headers()).get(AEDIFEX_LOCALE_HEADER))

  return (
    <html
      className={`${geistSans.variable} ${geistMono.variable} ${GeistPixelSquare.variable}`}
      lang={locale}
    >
      <body className="font-sans">
        <ClientBootstrap enableDevDiagnostics={enableDevDiagnostics} locale={locale}>
          {children}
        </ClientBootstrap>
        {enableDevDiagnostics && <Agentation />}
      </body>
    </html>
  )
}
