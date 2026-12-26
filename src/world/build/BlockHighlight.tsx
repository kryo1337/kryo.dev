import type { Ref } from 'react';
import { BoxGeometry, EdgesGeometry, type LineSegments } from 'three';

const GEOMETRY = (() => {
  const box = new BoxGeometry(1.02, 1.02, 1.02);
  const edges = new EdgesGeometry(box);
  box.dispose();
  return edges;
})();

export default function BlockHighlight({ ref }: { ref: Ref<LineSegments> }) {
  return (
    <lineSegments ref={ref} geometry={GEOMETRY} visible={false}>
      <lineBasicMaterial color="#ffffff" />
    </lineSegments>
  );
}
