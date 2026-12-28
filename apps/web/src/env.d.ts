/// <reference types="vite/client" />
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, any>;
  export default component;
}
declare module '*?worker&inline' {
  const workerConstructor: new () => Worker;
  export default workerConstructor;
}
interface Window {
  __TAURI__?: any;
  __TAURI_INTERNALS__?: any;
}
declare const __APP_VERSION__: string;