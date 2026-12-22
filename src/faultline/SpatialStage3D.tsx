import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SimSnapshot, Topology } from '../sim/types';

export interface SpatialStage3DProps {
  topology: Topology;
  snapshot: SimSnapshot;
}

function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2') || canvas.getContext('webgl'),
    );
  } catch {
    return false;
  }
}

/**
 * Optional lazy-loaded Three.js WebGL 3D spatial topology mode.
 * Maps component utilization to vertical pillar elevation, colors edges by
 * state, supports drag-to-orbit + scroll-to-zoom, and disposes GPU resources.
 */
const SpatialStage3D = memo(function SpatialStage3D({
  topology,
  snapshot,
}: SpatialStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglError] = useState<string | null>(() =>
    canUseWebGL()
      ? null
      : 'WebGL is unavailable on this browser/GPU. Switch back to 2D Stage.',
  );
  const snapshotRef = useRef(snapshot);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    if (webglError) return;
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    const width = host.clientWidth || 800;
    const height = host.clientHeight || 420;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x07080a);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(12, 18, 12);
    scene.add(dir);

    const grid = new THREE.GridHelper(32, 32, 0x262d3b, 0x151922);
    scene.add(grid);

    const xs = topology.nodes.map((n) => n.x);
    const ys = topology.nodes.map((n) => n.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2 || 0;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2 || 0;
    const span = Math.max(200, Math.max(...xs) - Math.min(...xs));
    const scale = 14 / span;

    const posMap = new Map<string, THREE.Vector3>();
    const pillars = new Map<
      string,
      { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }
    >();
    const disposables: Array<{ dispose: () => void }> = [];

    for (const node of topology.nodes) {
      const px = (node.x - cx) * scale;
      const pz = (node.y - cy) * scale;
      posMap.set(node.id, new THREE.Vector3(px, 0, pz));

      const geo = new THREE.BoxGeometry(1.3, 1, 1.3);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x22e3a1,
        metalness: 0.25,
        roughness: 0.45,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(px, 0.5, pz);
      scene.add(mesh);
      pillars.set(node.id, { mesh, mat });
      disposables.push(geo, mat);
    }

    for (const edge of topology.edges) {
      const a = posMap.get(edge.from);
      const b = posMap.get(edge.to);
      if (!a || !b) continue;
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a.x, 0.25, a.z),
        new THREE.Vector3(b.x, 0.25, b.z),
      ]);
      const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      disposables.push(geo, mat);
    }

    let yaw = 0.65;
    let pitch = 0.6;
    let dist = 18;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw -= (e.clientX - lastX) * 0.008;
      pitch = Math.max(0.2, Math.min(1.4, pitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      dist = Math.max(8, Math.min(36, dist + e.deltaY * 0.015));
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    let rafId = 0;
    const render = () => {
      const snap = snapshotRef.current;
      const faulted = new Set(snap.activeFailures.map((f) => f.nodeId));
      for (const [id, p] of pillars) {
        const st = snap.nodes[id];
        const util = Math.min(1, Math.max(0.08, st?.utilization ?? 0.1));
        const h = 0.5 + util * 5.2;
        p.mesh.scale.y = h;
        p.mesh.position.y = h / 2;
        if (faulted.has(id) || (st?.errorRate ?? 0) >= 0.05) {
          p.mat.color.setHex(0xff415c);
        } else if (util >= 0.78) {
          p.mat.color.setHex(0xffaa1d);
        } else {
          p.mat.color.setHex(0x22e3a1);
        }
      }

      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera.lookAt(0, 1, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    const onResize = () => {
      const w = host.clientWidth || 800;
      const h = host.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [topology, webglError]);

  if (webglError) {
    return (
      <div
        className="fl-stage-wrap"
        style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}
      >
        <p className="fl-muted-p">{webglError}</p>
      </div>
    );
  }

  return (
    <div className="fl-stage-wrap">
      <div className="fl-stage-legend fl-mono" aria-hidden="true">
        <span>WEBGL 3D SPATIAL VIEW</span>
        <span className="fl-leg-hint">
          Drag to orbit · Scroll to zoom · Height = Utilization
        </span>
      </div>
      <div
        ref={hostRef}
        style={{ width: '100%', height: '100%', minHeight: 320 }}
      />
    </div>
  );
});

export default SpatialStage3D;
