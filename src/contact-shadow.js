import * as T from 'three/webgpu';

export function makeContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(15, 18, 14, 0.64)');
  gradient.addColorStop(.57, 'rgba(15, 18, 14, 0.31)');
  gradient.addColorStop(1, 'rgba(15, 18, 14, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  for (const x of [15, 49]) for (const y of [19, 45]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(.65,.48);
    const wheelContact = ctx.createRadialGradient(0,0,1,0,0,11);
    wheelContact.addColorStop(0,'rgba(10, 12, 10, .42)');
    wheelContact.addColorStop(1,'rgba(10, 12, 10, 0)');
    ctx.fillStyle = wheelContact;
    ctx.fillRect(-11,-11,22,22);
    ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.PlaneGeometry(2.02, 2.78),
    new T.MeshBasicMaterial({map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1}));
  mesh.rotation.order = 'YXZ';
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
