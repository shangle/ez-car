declare module '@tweakpane/core' {
  export interface Semver {
    major: number;
    minor: number;
    patch: number;
  }
  export interface TpChangeEvent<T = unknown> {
    value: T;
  }
  export interface BaseParams {
    label?: string;
    index?: number;
    disabled?: boolean;
    hidden?: boolean;
  }
  export interface FolderParams extends BaseParams {
    title: string;
    expanded?: boolean;
  }
  export interface ButtonParams extends BaseParams {
    title: string;
  }
  export interface BindingParams extends BaseParams {
    min?: number;
    max?: number;
    step?: number;
    options?: Record<string, string | number>;
    [key: string]: unknown;
  }
  export interface BladeApi {
    dispose(): void;
  }
  export interface ButtonApi extends BladeApi {
    on(eventName: 'click', handler: () => void): ButtonApi;
  }
  export interface BindingApi<T = unknown> extends BladeApi {
    on(eventName: 'change', handler: (ev: TpChangeEvent<T>) => void): BindingApi<T>;
  }
  export class FolderApi implements BladeApi {
    addFolder(params: FolderParams): FolderApi;
    addButton(params: ButtonParams): ButtonApi;
    addBinding<O extends object, K extends keyof O>(
      obj: O,
      key: K,
      params?: BindingParams,
    ): BindingApi<O[K]>;
    remove(api: BladeApi): void;
    refresh(): void;
    dispose(): void;
  }
  export class PluginPool {}
  export interface TpPlugin {}
  export interface TpPluginBundle {}
  export type ArrayStyleListOptions<T> = Array<{ text: string; value: T }>;
  export type ObjectStyleListOptions<T> = Record<string, T>;
  export type ListParamsOptions<T> = ArrayStyleListOptions<T> | ObjectStyleListOptions<T>;
  export type BaseBladeParams = BaseParams;
  export type BindingApiEvents = Record<string, unknown>;
  export type BooleanInputParams = BindingParams;
  export type BooleanMonitorParams = BindingParams;
  export type ColorInputParams = BindingParams;
  export type InputBindingApi<T = unknown> = BindingApi<T>;
  export type ListInputBindingApi<T = unknown> = BindingApi<T>;
  export type MonitorBindingApi<T = unknown> = BindingApi<T>;
  export type NumberInputParams = BindingParams;
  export type NumberMonitorParams = BindingParams;
  export type Point2dInputParams = BindingParams;
  export type Point3dInputParams = BindingParams;
  export type Point4dInputParams = BindingParams;
  export type SliderInputBindingApi = BindingApi<number>;
  export type StringInputParams = BindingParams;
  export type StringMonitorParams = BindingParams;
  export interface TabApi extends BladeApi {}
  export interface TabPageApi extends FolderApi {}
  export interface TabPageParams { title: string; }
  export interface TabParams { pages: TabPageParams[]; }
}
