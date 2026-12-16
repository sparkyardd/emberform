import type { ReactNode } from "react";

import "./globals.css";
import { AppPreferencesProvider } from "../lib/preferences";
import NavigationLoading from "../lib/ui/NavigationLoading";

export const metadata = {
  title: "emberform — формы и опросы",
  description:
    "Создавайте формы, собирайте ответы и управляйте ими в Sparkyard Emberform.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <meta name="theme-color" content="#0c0d11" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin=""
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&family=Unbounded:wght@400;500;600&family=Lora:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>
        <AppPreferencesProvider>
          <NavigationLoading />
          {children}
        </AppPreferencesProvider>
      </body>
    </html>
  );
}
