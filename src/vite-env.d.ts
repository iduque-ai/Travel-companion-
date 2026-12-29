/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module '*?worker&url' {
  const src: string;
  export default src;
}
