import './globals.css'

export const metadata = {
  title: 'Ballast — preflight for Filecoin Onchain Cloud',
  description:
    'Four read-only checks that tell you whether a wallet can actually store data on Filecoin Onchain Cloud — before you write a line of app code.',
}

export const viewport = {
  themeColor: '#0b1417',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/*
          Loaded via <link> rather than next/font so an offline build degrades to
          the fallback stack instead of failing outright.
        */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
