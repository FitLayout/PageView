/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** 'true' disables the authentication completely (development only) */
    readonly VITE_AUTH_DISABLED?: string;
}
