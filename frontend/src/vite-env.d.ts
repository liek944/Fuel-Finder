/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_INCLUDE_ADMIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}