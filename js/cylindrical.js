import * as THREE from '../vendor/three.module.js';

const maxHorizontalSpan = THREE.MathUtils.degToRad(140);
const tilePadding = THREE.MathUtils.degToRad(2);
const tileBudget = 4_000_000;

export function useCylindrical(renderer, mode, aspect) {
  return renderer.capabilities.isWebGL2
    && (mode === 'cylindrical' || (mode !== 'perspective' && aspect >= 2.2))
    && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
}

export function cylindricalFrustum(aspect, pitch) {
  const span = maxHorizontalSpan * Math.min(1, aspect / 4);
  const step = span / 3;
  const halfHeight = span / (2 * aspect);
  const center = Math.tan(pitch);
  const bottom = center - halfHeight;
  const top = center + halfHeight;
  const tileAngle = step / 2 + tilePadding;
  const edgeDepth = Math.cos(tileAngle);
  return {
    span, step, halfHeight, center,
    side: Math.tan(tileAngle),
    bottom: Math.min(bottom, bottom / edgeDepth),
    top: Math.max(top, top / edgeDepth),
  };
}

export function cylindricalTargetSize(width, height, maxSize) {
  const tileWidth = Math.ceil(width / 3);
  const scale = Math.min(1, maxSize / Math.max(tileWidth, height), Math.sqrt(tileBudget / (3 * tileWidth * height)));
  return [Math.max(1, Math.floor(tileWidth * scale)), Math.max(1, Math.floor(height * scale))];
}

export function configureCylindricalCamera(tile, source, frustum, offset) {
  const { near, far } = source;
  const { side, bottom, top } = frustum;
  tile.position.copy(source.position);
  tile.rotation.set(0, source.rotation.y - offset, 0);
  tile.projectionMatrix.makePerspective(-side * near, side * near, top * near, bottom * near, near, far);
  tile.projectionMatrixInverse.copy(tile.projectionMatrix).invert();
}

export class CylindricalProjection {
  constructor(renderer) {
    this.renderer = renderer;
    const gl = renderer.getContext();
    const sampleCounts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    this.samples = Math.max(0, ...sampleCounts.filter(count => count <= 4));
    this.tiles = Array.from({ length: 3 }, () => new THREE.PerspectiveCamera());
    this.uniforms = {
      leftTile: { value: null }, centerTile: { value: null }, rightTile: { value: null },
      span: { value: 0 }, step: { value: 0 }, halfHeight: { value: 0 }, center: { value: 0 },
      side: { value: 0 }, bottom: { value: 0 }, top: { value: 0 },
    };
    this.screen = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 screenUV;
        void main() {
          screenUV = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D leftTile, centerTile, rightTile;
        uniform float span, step, halfHeight, center, side, bottom, top;
        varying vec2 screenUV;
        void main() {
          float theta = (screenUV.x - 0.5) * span;
          float tile = clamp(floor(theta / step + 0.5), -1.0, 1.0);
          float localAngle = theta - tile * step;
          float y = (2.0 * screenUV.y - 1.0) * halfHeight + center;
          vec2 plane = vec2(sin(localAngle), y) / cos(localAngle);
          vec2 tileUV = vec2(0.5 + plane.x / (2.0 * side), (plane.y - bottom) / (top - bottom));
          if (tile < 0.0) gl_FragColor = texture2D(leftTile, tileUV);
          else if (tile > 0.0) gl_FragColor = texture2D(rightTile, tileUV);
          else gl_FragColor = texture2D(centerTile, tileUV);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })));
  }

  resize(width, height, aspect) {
    this.aspect = aspect;
    const [w, h] = cylindricalTargetSize(width, height, this.renderer.capabilities.maxTextureSize);
    if (this.targets?.[0].width === w && this.targets[0].height === h) return;
    this.releaseTargets();
    this.targets = this.tiles.map(() => new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, samples: this.samples,
    }));
    ['leftTile', 'centerTile', 'rightTile'].forEach((name, i) => { this.uniforms[name].value = this.targets[i].texture; });
  }

  releaseTargets() {
    for (const target of this.targets ?? []) target.dispose();
    this.targets = null;
  }

  render(scene, source) {
    const frustum = cylindricalFrustum(this.aspect, source.rotation.x);
    for (const [name, value] of Object.entries(frustum)) this.uniforms[name].value = value;
    for (let i = 0; i < this.tiles.length; i++) {
      configureCylindricalCamera(this.tiles[i], source, frustum, (i - 1) * frustum.step);
      this.renderer.setRenderTarget(this.targets[i]);
      this.renderer.render(scene, this.tiles[i]);
    }
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.screen, this.camera);
  }
}
