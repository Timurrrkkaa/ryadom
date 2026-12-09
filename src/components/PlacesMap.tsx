import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Trash2 } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { distanceKm, formatKm } from '../lib/geo';
import { searchCity, type CityHit } from '../lib/weather';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText, Input } from './ui';

interface Place {
  id: string;
  authorId: string;
  city: string;
  lat: number;
  lon: number;
  note: string;
}

const dot = (color: string, size = 18) =>
  L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>`,
  });

export default function PlacesMap() {
  const { user, pair, profile, partner } = useApp();
  const [places, setPlaces] = useState<Place[]>([]);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<CityHit[]>([]);
  const [chosen, setChosen] = useState<CityHit | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | undefined>(undefined);
  const layerRef = useRef<L.LayerGroup | undefined>(undefined);
  const pairId = pair?.id;

  useEffect(() => {
    if (!pairId) return;
    return onSnapshot(query(collection(db, 'pairs', pairId, 'places'), orderBy('createdAt', 'asc')), (s) =>
      setPlaces(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Place, 'id'>) }))),
    );
  }, [pairId]);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2 || s === chosen?.city) return setHits([]);
    const id = setTimeout(() => searchCity(s).then(setHits).catch(() => setHits([])), 350);
    return () => clearTimeout(id);
  }, [q, chosen]);

  // создаём карту один раз
  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const m = L.map(elRef.current, { zoomControl: false, attributionControl: true }).setView([50, 20], 3);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
    }).addTo(m);
    layerRef.current = L.layerGroup().addTo(m);
    mapRef.current = m;
    return () => {
      m.remove();
      mapRef.current = undefined;
    };
  }, []);

  // перерисовываем маркеры
  useEffect(() => {
    const m = mapRef.current;
    const g = layerRef.current;
    if (!m || !g || !profile) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [];
    const add = (lat: number, lon: number, color: string, label: string, size = 18) => {
      L.marker([lat, lon], { icon: dot(color, size) }).bindTooltip(label).addTo(g);
      pts.push([lat, lon]);
    };
    add(profile.lat, profile.lon, '#f43f5e', `${profile.name}: ${profile.city}`, 22);
    if (partner) {
      add(partner.lat, partner.lon, '#6366f1', `${partner.name}: ${partner.city}`, 22);
      L.polyline(
        [[profile.lat, profile.lon], [partner.lat, partner.lon]],
        { color: '#f43f5e', weight: 3, dashArray: '6 8', opacity: 0.8 },
      ).addTo(g);
    }
    places.forEach((p) => add(p.lat, p.lon, '#f59e0b', p.note ? `${p.city} — ${p.note}` : p.city, 14));
    if (pts.length === 1) m.setView(pts[0], 5);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 7 });
    setTimeout(() => m.invalidateSize(), 50);
  }, [places, profile, partner]);

  if (!user || !pair || !profile) return null;
  const km = partner ? distanceKm(profile.lat, profile.lon, partner.lat, partner.lon) : 0;

  async function add() {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      await addDoc(collection(db, 'pairs', pair!.id, 'places'), {
        authorId: user!.uid, city: chosen.city, lat: chosen.lat, lon: chosen.lon, note: note.trim().slice(0, 80),
        createdAt: serverTimestamp(),
      });
      setChosen(null); setQ(''); setNote('');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between">
        <div className="text-xs uppercase tracking-widest opacity-50">Наша карта</div>
        {km > 0 && <div className="text-xs opacity-60">между вами {formatKm(km)}</div>}
      </div>
      <div ref={elRef} className="h-64 w-full overflow-hidden rounded-2xl" style={{ zIndex: 0 }} />
      <p className="text-xs opacity-60">🔴 ты · 🟣 {partner?.name ?? 'партнёр'} · 🟠 места вашей истории</p>

      {places.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {places.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl bg-black/5 px-3 py-2 text-sm dark:bg-white/10">
              <span>📍 {p.city}{p.note ? ` — ${p.note}` : ''}</span>
              {p.authorId === user.uid && (
                <button aria-label="Удалить" onClick={() => deleteDoc(doc(db, 'pairs', pair.id, 'places', p.id)).catch((e) => setError(errMsg(e)))}>
                  <Trash2 className="h-4 w-4 opacity-50" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Input placeholder="Добавить место: город" value={q} onChange={(e) => { setQ(e.target.value); setChosen(null); }} />
      {hits.length > 0 && (
        <ul className="flex flex-col gap-1">
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon}`}>
              <button className="flex w-full items-center gap-2 rounded-xl bg-black/5 px-3 py-2 text-left text-sm dark:bg-white/10" onClick={() => { setChosen(h); setQ(h.city); setHits([]); }}>
                <MapPin className="h-4 w-4 shrink-0 opacity-60" /> {h.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {chosen && (
        <>
          <Input placeholder="Что здесь было / будет? (необязательно)" value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} />
          <Button loading={busy} onClick={add}>Закрепить на карте</Button>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
