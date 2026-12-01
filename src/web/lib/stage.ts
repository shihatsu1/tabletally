export interface Point { x: number; y: number }
export interface Rect { left: number; top: number; width: number; height: number }
/** Inverse of translateX(viewportWidth) rotate(90deg), including a rect's whole bounding box. */
export function toStage(value: Rect, rotated: boolean, viewportWidth: number): Rect;
export function toStage(value: Point, rotated: boolean, viewportWidth: number): Point;
export function toStage(value: Point | Rect, rotated: boolean, viewportWidth: number): Point | Rect {
  if (!rotated) return 'left' in value ? { left: value.left, top: value.top, width: value.width, height: value.height } : { x: value.x, y: value.y };
  if ('left' in value) return { left: value.top, top: viewportWidth - value.left - value.width, width: value.height, height: value.width };
  return { x: value.y, y: viewportWidth - value.x };
}
