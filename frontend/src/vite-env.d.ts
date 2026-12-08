/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_OWNER_PORTAL_URL_TEMPLATE?: string
  readonly VITE_OWNER_PORTAL_BASE_DOMAIN?: string
  readonly VITE_SUPPORT_EMAIL?: string
  readonly VITE_INCLUDE_ADMIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}