import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { datesBetween, istanbulDate, kmReport, ownerReport, periodReport, summarizeDay, washerReport, worstOffenders } from '@ayt/shared';
import type { DayInfo, Visit } from '@ayt/shared';
import { useStaffWashers, useStore, useVehicles } from '../data/StoreContext';
import { useAuth } from '../auth/AuthProvider';
import { downloadXlsx, toSheetRows, toVisitRows } from '../lib/exportXlsx';
import { PRESET_LABELS, rangePreset, type Preset } from '../lib/ranges';
import { Icon } from '../Icon';
import { Ring } from '../Ring';
import { EMBED_BLOCKED, IS_EMBED } from '../lib/embed';
import { isNative } from '../lib/native';

type Tab = 'daily' | 'vehicles' | 'km' | 'owners' | 'worst' | 'staff';
const TABS: [Tab, string][] = [['daily', 'Günlük'], ['vehicles', 'Araçlar'], ['km', 'Km'], ['owners', 'Kişiler'], ['worst', 'Sık aksatanlar'], ['staff', 'Personel']];
const km = (n: number) => n.toLocaleString('tr-TR');
const pctText = (r: number) => `%${Math.round(r * 100)}`;
const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' });

function RateBadge({ rate }: { rate: number }) {
  const cls = rate >= 0.9 ? 'green' : rate >= 0.6 ? 'amber' : 'red';
  return <span className={`pill ${cls}`}>{pctText(rate)}</span>;
}

export function Reports() {
  const store = useStore();
  const vehicles = useVehicles();
  const { user } = useAuth();
  // yetkililer yıkamacı değildir: personel raporunda yalnız yıkadıkları varsa görünürler
  const washers = useStaffWashers(user?.role === 'admin');
  const today = istanbulDate(store.now());
  const [preset, setPreset] = useState<Preset | 'custom'>('thisMonth');
  const [range, setRange] = useState(() => rangePreset('thisMonth', today));
  const [data, setData] = useState<{ visits: Visit[]; days: DayInfo[] } | null>(null);
  const [tab, setTab] = useState<Tab>('daily');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setData(null);
    store.loadRange(range.from, range.to)
      .then((d) => { if (live) setData(d); })
      .catch(() => { if (live) setData({ visits: [], days: [] }); setError('Rapor verisi yüklenemedi. Bağlantınızı kontrol edin.'); });
    return () => { live = false; };
  }, [store, range.from, range.to]);

  const computed = useMemo(() => {
    if (!vehicles || !data) return null;
    const holidays = new Set(data.days.filter((d) => d.holiday).map((d) => d.date));
    const to = range.to > today ? today : range.to;
    const days: DayInfo[] = datesBetween(range.from, to).map((date) => ({ date, holiday: holidays.has(date) }));
    const daily = days.map((d) => summarizeDay(vehicles, d, data.visits.filter((v) => v.date === d.date)))
      .filter((s) => s.expected > 0 || s.holiday).reverse();
    const stats = periodReport(vehicles, days, data.visits);
    const owners = ownerReport(stats);
    const worst = worstOffenders(stats, 20);
    const expected = stats.reduce((a, s) => a + s.expected, 0);
    const arrived = stats.reduce((a, s) => a + s.arrived, 0);
    const staff = washerReport(data.visits, washers, days.map((d) => d.date));
    const kms = kmReport(data.visits, vehicles);
    return { daily, stats, owners, worst, expected, arrived, staff, kms };
  }, [vehicles, data, range, today, washers]);

  function choose(p: Preset) { setPreset(p); setRange(rangePreset(p, today)); }
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  function setFrom(v: string) { if (isDate(v) && v <= range.to) { setPreset('custom'); setRange({ ...range, from: v }); } }
  function setTo(v: string) { if (isDate(v) && v >= range.from) { setPreset('custom'); setRange({ ...range, to: v }); } }

  async function exportAll() {
    if (!computed) return;
    if (IS_EMBED) return setError(EMBED_BLOCKED);
    await downloadXlsx(`yikama-raporu_${range.from}_${range.to}.xlsx`, {
      'Günlük': [['Tarih', 'Beklenen', 'Yıkanan', 'Yıkanmayan', 'Tatil'],
        ...computed.daily.map((d) => [d.date, d.expected, d.arrived, d.expected - d.arrived, d.holiday ? 'Evet' : ''])],
      'Araçlar': toSheetRows(computed.stats),
      'Km': [['Plaka', 'Sahibi', 'İlk km', 'Son km', 'Yapılan km', 'Okuma sayısı', 'Son okuma'],
        ...computed.kms.map((k) => [k.plate, k.ownerName, k.firstKm, k.lastKm, k.driven, k.readings, k.lastDate])],
      'Kişiler': [['Kişi', 'Araç', 'Beklenen', 'Yıkanan', 'Yıkanmayan', 'Yıkanma Oranı (%)'],
        ...computed.owners.map((o) => [o.ownerName, o.vehicles, o.expected, o.arrived, o.missed, Math.round(o.rate * 100)])],
      'Sık Aksatanlar': toSheetRows(computed.worst),
      'Yıkamalar': toVisitRows(data!.visits, vehicles!),
      'Personel': [['Personel', 'Yıkadığı', 'Çalıştığı gün', 'Günlük ort.', 'En yoğun gün', 'O gün'],
        ...computed.staff.map((w) => [w.name, w.washed, w.daysWorked, w.perDay, w.busiestDate ?? '', w.busiestCount])],
    });
  }

  return (
    <div>
      <div className="page-head"><div><h1>Raporlar</h1><div className="sub-title">{shortDate(range.from)} – {shortDate(range.to)}</div></div><span className="spacer" />
        <div className="row no-print">
          <button className="btn small" onClick={exportAll} disabled={!computed}><Icon name="download" size={16} /> Excel</button>
          {!isNative() && <button className="btn small" onClick={() => (IS_EMBED ? setError(EMBED_BLOCKED) : window.print())}>Yazdır / PDF</button>}
        </div>
      </div>

      <div className="seg no-print">
        {(Object.keys(PRESET_LABELS) as Preset[]).map((p) => (
          <button key={p} className={preset === p ? 'on' : ''} onClick={() => choose(p)}>{PRESET_LABELS[p]}</button>
        ))}
      </div>
      <div className="row no-print" style={{ flexWrap: 'nowrap' }}>
        <label style={{ flex: 1, margin: 0 }}>Başlangıç
          <input type="date" value={range.from} max={range.to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label style={{ flex: 1, margin: 0 }}>Bitiş
          <input type="date" value={range.to} min={range.from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}

      {!computed ? <p className="muted center">Yükleniyor…</p> : (
        <>
          <div className="hero">
            <Ring value={computed.expected ? computed.arrived / computed.expected : 0} size={104} stroke={10} />
            <div className="nums">
              <div className="muted">Toplam yıkanma oranı</div>
              <div className="stat g"><b>{computed.arrived}</b><span>yıkandı</span></div>
              <div className="stat r"><b>{computed.expected - computed.arrived}</b><span>yıkanmadı · {computed.expected} beklenen</span></div>
            </div>
          </div>

          <div className="seg no-print">
            {TABS.map(([t, label]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}</button>)}
          </div>

          <div className="card scroll-x" style={{ padding: 8 }}>
            {tab === 'daily' && (
              <table>
                <thead><tr><th>Tarih</th><th className="num">Beklenen</th><th className="num">Yıkanan</th><th className="num">Yıkanmayan</th><th /></tr></thead>
                <tbody>
                  {computed.daily.map((d) => (
                    <tr key={d.date}>
                      <td><Link to={`/gun/${d.date}`}>{shortDate(d.date)}</Link></td>
                      {d.holiday ? <td colSpan={4}><span className="pill gray">Tatil</span></td> : <>
                        <td className="num">{d.expected}</td><td className="num">{d.arrived}</td>
                        <td className="num">{d.expected - d.arrived}</td>
                        <td className="num"><RateBadge rate={d.arrived / d.expected} /></td>
                      </>}
                    </tr>
                  ))}
                  {computed.daily.length === 0 && <tr><td colSpan={5} className="empty">Bu aralıkta gün yok.</td></tr>}
                </tbody>
              </table>
            )}
            {(tab === 'vehicles' || tab === 'worst') && (
              <table>
                <thead><tr><th>Plaka</th><th>Sahibi</th><th className="num">Beklenen</th><th className="num">Yıkanmayan</th><th className="num">Oran</th></tr></thead>
                <tbody>
                  {(tab === 'worst' ? computed.worst : computed.stats).map((s) => (
                    <tr key={s.plateNorm}>
                      <td><span className="plate">{s.plate}</span></td><td>{s.ownerName}</td>
                      <td className="num">{s.expected}</td><td className="num">{s.missed}</td>
                      <td className="num"><RateBadge rate={s.rate} /></td>
                    </tr>
                  ))}
                  {(tab === 'worst' ? computed.worst : computed.stats).length === 0 && (
                    <tr><td colSpan={5} className="empty">{tab === 'worst' ? 'Bu aralıkta aksatan araç yok.' : 'Kayıt yok.'}</td></tr>
                  )}
                </tbody>
              </table>
            )}
            {tab === 'km' && (
              <table>
                <thead><tr><th>Plaka</th><th>Sahibi</th><th className="num">İlk km</th><th className="num">Son km</th><th className="num">Yapılan</th></tr></thead>
                <tbody>
                  {computed.kms.map((k) => (
                    <tr key={k.plateNorm}>
                      <td><span className="plate">{k.plate}</span></td><td>{k.ownerName}</td>
                      <td className="num">{km(k.firstKm)}</td><td className="num">{km(k.lastKm)}</td><td className="num"><b>{km(k.driven)}</b></td>
                    </tr>
                  ))}
                  {computed.kms.length === 0 && <tr><td colSpan={5} className="empty">Bu aralıkta km kaydı yok.</td></tr>}
                </tbody>
              </table>
            )}
            {tab === 'staff' && (
              <table>
                <thead><tr><th>Personel</th><th className="num">Yıkadığı</th><th className="num">Gün</th><th className="num">Günlük ort.</th><th>En yoğun gün</th></tr></thead>
                <tbody>
                  {computed.staff.map((w) => (
                    <tr key={w.uid}>
                      <td>{w.name}</td><td className="num"><b>{w.washed}</b></td><td className="num">{w.daysWorked}</td>
                      <td className="num">{w.perDay.toLocaleString('tr-TR')}</td>
                      <td>{w.busiestDate ? `${shortDate(w.busiestDate)} (${w.busiestCount})` : '—'}</td>
                    </tr>
                  ))}
                  {computed.staff.length === 0 && <tr><td colSpan={5} className="empty">Kayıt yok.</td></tr>}
                </tbody>
              </table>
            )}
            {tab === 'owners' && (
              <table>
                <thead><tr><th>Kişi</th><th className="num">Araç</th><th className="num">Beklenen</th><th className="num">Yıkanmayan</th><th className="num">Oran</th></tr></thead>
                <tbody>
                  {computed.owners.map((o) => (
                    <tr key={o.ownerName}>
                      <td>{o.ownerName || '—'}</td><td className="num">{o.vehicles}</td><td className="num">{o.expected}</td>
                      <td className="num">{o.missed}</td><td className="num"><RateBadge rate={o.rate} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
