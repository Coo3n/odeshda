import { Footprints, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type Ref } from 'react';
import { MannequinAvatar, type AvatarCaptureHandle } from '../../avatar/MannequinAvatar';
import { DEMO_WARDROBE } from '../../data/demoWardrobe';
import type { BodyProfile } from '../../services/bodyProfile';
import type { Category, Garment } from '../../types';
import { pictureUrl } from './ClosetParts';
import type { ClosetItem } from './closetTypes';

const LAYERS: Category[] = ['bottoms', 'tops', 'outerwear'];
const PORTRAIT = { blobUrl: `${import.meta.env.BASE_URL}mannequins/demo-portrait.glb`, neckSkinHex: '#b7744e' };

export const MODELS: { id: string; label: string; body: BodyProfile; portrait: boolean }[] = [
  { id: 'regular', label: 'обычный', body: { gender: 'male', heightCm: 180, weightKg: 71 }, portrait: true },
  { id: 'big', label: 'крупный', body: { gender: 'male', heightCm: 188, weightKg: 98 }, portrait: true },
  { id: 'slim', label: 'худой', body: { gender: 'male', heightCm: 176, weightKg: 58 }, portrait: true },
  { id: 'girl', label: 'девушка', body: { gender: 'female', heightCm: 170, weightKg: 57 }, portrait: false },
];

/** 3D-версия вещи: готовая у встроенных, а у своих выкройка с тканью, снятой с фото. */
export function garmentOf(item: ClosetItem): Garment | undefined {
  if (item.shape && item.texture && (item.slot === 'tops' || item.slot === 'bottoms' || item.slot === 'outerwear')) {
    return {
      id: item.id,
      name: item.name,
      category: item.slot,
      status: 'ready',
      color: item.colors?.[0],
      meshUrl: `${import.meta.env.BASE_URL}garment-templates/${item.shape}/garment_{gender}.glb`,
      textureUrl: pictureUrl(item.texture),
      sleeve: item.shape === 'tank' ? 'none' : undefined,
    };
  }
  const garment = item.demo ? DEMO_WARDROBE.find(g => g.id === item.id.replace('demo-', 'g-')) : undefined;
  // Сайт может лежать не в корне домена, поэтому путь считается от базового адреса.
  return garment && { ...garment, meshUrl: garment.meshUrl?.replace(/^\//, import.meta.env.BASE_URL) };
}

export default function ModelStage({ items, model, captureRef }: { items: ClosetItem[]; model: string; captureRef: Ref<AvatarCaptureHandle> }) {
  const [ready, setReady] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [close, setClose] = useState(false);
  const drag = useRef<number | null>(null);
  // На телефоне переключатели стоят в два ряда, модели нужно больше места снизу.
  const [phone, setPhone] = useState(() => matchMedia('(max-width: 820px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width: 820px)');
    const onChange = () => setPhone(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const person = MODELS.find(m => m.id === model) ?? MODELS[0];
  const key = items.map(i => `${i.id}:${i.shape ?? ''}:${i.texture?.size ?? 0}`).join('|');
  const garments = useMemo(
    () => items.map(garmentOf).filter((g): g is Garment => Boolean(g)).sort((a, b) => LAYERS.indexOf(a.category) - LAYERS.indexOf(b.category)),
    // Новый массив с теми же вещами не должен переодевать модель.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const missing = items.filter(i => !garmentOf(i));

  useEffect(() => setRotation(0), [model]);

  const move = (e: PointerEvent) => {
    if (drag.current === null) return;
    const dx = e.clientX - drag.current;
    drag.current = e.clientX;
    setRotation(r => r + dx * 0.5);
  };

  return (
    <div className="od-model">
      <div
        className="od-model__drag"
        role="slider"
        tabIndex={0}
        aria-label="Повернуть модель"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={((Math.round(rotation) % 360) + 360) % 360}
        onKeyDown={e => {
          if (e.key === 'ArrowLeft') setRotation(r => r - 30);
          if (e.key === 'ArrowRight') setRotation(r => r + 30);
        }}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = e.clientX;
        }}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <MannequinAvatar
          ref={captureRef}
          onReadyChange={setReady}
          mood="gala"
          rotation={rotation}
          zoom={1}
          equippedGarments={garments}
          livePose={null}
          insetTop={phone ? 56 : 26}
          insetBottom={phone ? 108 : 66}
          insetRight={0}
          detail={close}
          avatarHead={person.portrait ? PORTRAIT : null}
          bodyProfile={person.body}
        />
      </div>
      {!ready && <p className="od-model__wait">Модель выходит…</p>}
      <div className="od-model__tools">
        <button className="od-round" onClick={() => setRotation(r => Math.round(r / 90) * 90 + 90)} aria-label="Повернуть" title="Повернуть"><RotateCw size={16} /></button>
        <button className="od-round" onClick={() => setClose(c => !c)} aria-label={close ? 'В полный рост' : 'Ближе'} title={close ? 'В полный рост' : 'Ближе'}>
          {close ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
        </button>
      </div>
      {missing.length > 0 && (
        <p className="od-model__missing"><Footprints size={13} /> Нет 3D: {missing.map(i => i.name).join(', ')}</p>
      )}
    </div>
  );
}
