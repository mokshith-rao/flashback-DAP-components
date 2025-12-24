/// <reference types="vite/client" />

type ViteEnv = {
  readonly VITE_WS_URL?: string
  readonly VITE_AUTH_TOKEN?: string
}

interface ImportMetaEnv extends ViteEnv {}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
