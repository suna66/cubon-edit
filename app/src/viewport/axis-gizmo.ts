import * as THREE from 'three/webgpu';

function createAxisLabelSprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = color;
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 32, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.42, 0.42, 0.42);
  return sprite;
}

/**
 * Corner orientation gizmo showing X (Red), Y (Green), Z (Blue) directions.
 */
export class AxisGizmo {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, 0.1, 20);
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly sizePx = 88;

  constructor() {
    this.addAxis(new THREE.Vector3(1, 0, 0), 0xff5a5f, 'X', '#ff5a5f');
    this.addAxis(new THREE.Vector3(0, 1, 0), 0x4cc964, 'Y', '#4cc964');
    this.addAxis(new THREE.Vector3(0, 0, 1), 0x4f9bff, 'Z', '#4f9bff');
  }

  private addAxis(dir: THREE.Vector3, hex: number, label: string, cssColor: string): void {
    const geom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), dir]);
    const mat = new THREE.LineBasicMaterial({ color: hex });
    const line = new THREE.Line(geom, mat);
    this.scene.add(line);
    this.disposables.push(geom, mat);

    const sprite = createAxisLabelSprite(label, cssColor);
    sprite.position.copy(dir).multiplyScalar(1.22);
    this.scene.add(sprite);
    this.disposables.push(sprite.material);
    if (sprite.material.map) {
      this.disposables.push(sprite.material.map);
    }
  }

  render(renderer: THREE.WebGPURenderer, mainCamera: THREE.Camera, width: number, height: number): void {
    if (width < this.sizePx || height < this.sizePx) {
      return;
    }
    this.camera.position.copy(mainCamera.position).sub(this.getMainTargetHint(mainCamera)).normalize().multiplyScalar(5);
    if (this.camera.position.lengthSq() === 0) {
      this.camera.position.set(0, 0, 5);
    }
    this.camera.quaternion.copy(mainCamera.quaternion);
    this.camera.position.set(0, 0, 5).applyQuaternion(mainCamera.quaternion);
    this.camera.lookAt(0, 0, 0);

    const padding = 10;
    const x = width - this.sizePx - padding;
    // WebGPURenderer uses top-left origin (Y-down) for viewport and scissor
    const y = height - this.sizePx - padding;

    const prevScissorTest = renderer.getScissorTest();
    renderer.clearDepth();
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, this.sizePx, this.sizePx);
    renderer.setViewport(x, y, this.sizePx, this.sizePx);
    renderer.render(this.scene, this.camera);
    renderer.setScissorTest(prevScissorTest);
    renderer.setViewport(0, 0, width, height);
  }

  private getMainTargetHint(_cam: THREE.Camera): THREE.Vector3 {
    return new THREE.Vector3(0, 0, 0);
  }

  dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
