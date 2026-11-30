export function installCanvasDocument() {
  const previousDocument = globalThis.document;
  const context = new Proxy({
    createImageData: (width, height) => ({data:new Uint8ClampedArray(width * height * 4)}),
  }, {get: (target, property) => target[property] ?? (() => {}), set: (target, property, value) => {
    target[property] = value;
    return true;
  }});
  globalThis.document = {createElement:() => ({getContext:() => context})};
  return () => { globalThis.document = previousDocument; };
}
