import type { Metadata } from 'next';
import { QueryProvider } from '@/providers/query-provider';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('http://localhost:3000'),
  title: {
    default: 'ContractGuard AI - Catch breaking API changes before they break your app',
    template: '%s | ContractGuard AI'
  },
  description: 'Local-first API contract monitoring and AI-assisted repair for OpenAPI-based applications.',
  openGraph: {
    title: 'ContractGuard AI',
    description: 'Local-first API contract monitoring and AI-assisted repair for OpenAPI-based applications.',
    type: 'website',
    siteName: 'ContractGuard AI'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ContractGuard AI',
    description: 'Catch breaking API changes before they break your app.'
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
