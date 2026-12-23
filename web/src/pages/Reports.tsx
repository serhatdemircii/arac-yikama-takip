import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, datesBetween, istanbulDate, kmReport, ownerReport, periodReport, summarizeDay, washerReport, weekStart, worstOffenders } from '@ayt/shared';
import type { DayInfo, Visit } from '@ayt/shared';
import { useStaffWashers, useStore, useVehicles } from '../data/StoreContext';
import { useAuth } from '../auth/AuthProvider';
import { downloadXlsx, toSheetRows, toVisitRows } from '../lib/exportXlsx';
import { PRESET_LABELS, rangePreset, type Preset } from '../lib/ranges';
import { Icon } from '../Icon';
import { Ring } from '../Ring';
import { EMBED_BLOCKED, IS_EMBED } from '../lib/embed';
import { isNative } from '../lib/native';

type Tab = 'weekly' | 'daily' | 'vehicles' | 'km' | 'owners' | 'worst' | 'staff';
const TABS: [Tab, string][] = [['weekly', 'Haftalık'], ['daily', 'Günlük'], ['vehicles', 'Araçlar'], ['km', 'Km'], ['owners', 'Kişiler'], ['worst', 'Sık aksatanlar'], ['staff', 'Personel']];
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
  const [tab, setTab] = useState<Tab>('weekly');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setData(null);
    // haftalık sayım için dönemin ilk haftasının pazartesisinden yüklenir
    store.loadRange(weekStart(range.from), range.to)
      .then((d) => { if (live) setData(d); })
      .catch(() => { if (live) setData({ visits: [], days: [] }); setError('Rapor verisi yüklenemedi. Bağlantınızı kontrol edin.'); });
    return () => { live = false; };
  }, [store, range.from, range.to]);

  const computed = useMemo(() => {
    if (!vehicles || !data) return null;
    const holidays = new Set(data.days.filter((d) => d.holiday).map((d) => d.date));
    const to = range.to > today ? today : range.to;
    const days: DayInfo[] = datesBetween(range.from, to).map((date) => ({ date, holiday: holidays.has(date) }));
    const inRange = data.visits.filter((v) => v.date >= range.from && v.date <= to);
    // her gün: o gün yapılan yıkama ve haftanın o güne kadarki durumu (pazartesi sıfırlanır)
    const daily = days.map((d) => summarizeDay(vehicles, d, data.visits))
      .filter((s) => s.expected > 0 || s.holiday || s.washedToday > 0).reverse();
    // her hafta: haftanın (dönem içindeki) son günündeki durum, yıkama sayısı dönem içinden
    const weekly = [...new Set(days.map((d) => weekStart(d.date)))].map((w) => {
      const last = [addDays(w, 6), to].sort()[0];
      const s = summarizeDay(vehicles, { date: last, holiday: false }, data.visits);
      const washes = inRange.filter((v) => v.date >= w && v.date <= last).length;
      return { from: w < range.from ? range.from : w, to: last, expected: s.expected, arrived: s.arrived, washes };
    }).filter((w) => w.expected > 0 || w.washes > 0).reverse();
    const stats = periodReport(vehicles, days, inRange);
    const owners = ownerReport(stats);
    const worst = worstOffenders(stats, 20);
    const expected = stats.reduce((a, s) => a + s.expected, 0);
    const arrived = stats.reduce((a, s) => a + s.arrived, 0);
    const staff = washerReport(inRange, washers, days.map((d) => d.date));
    const kms = kmReport(inRange, vehicles);
    const never = stats.filter((s) => s.arrived === 0).length;
    return { daily, weekly, stats, owners, worst, expected, arrived, staff, kms, washes: inRange.length, never, inRange };
  }, [vehicles, data, range, today, washers]);

  function choose(p: Preset) { setPreset(p); setRange(rangePreset(p, today)); }
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  function setFrom(v: string) { if (isDate(v) && v <= range.to) { setPreset('custom'); setRange({ ...range, from: v }); } }
  function setTo(v: string) { if (isDate(v) && v >= range.from) { setPreset('custom'); setRange({ ...range, to: v }); } }

  async function exportAll() {
    if (!computed) return;
    if (IS_EMBED) return setError(EMBED_BLOCKED);
    await downloadXlsx(`yikama-raporu_${range.from}_${range.to}.xlsx`, {
      'Haftalık': [['Hafta başı', 'Hafta sonu', 'Araç', 'Yıkanan araç', 'Kalan', 'Yıkama sayısı'],
        ...computed.weekly.map((w) => [w.from, w.to, w.expected, w.arrived, w.expected - w.arrived, w.washes])],
      'Günlük': [['Tarih', 'O gün yıkanan', 'Hafta: yıkanan araç', 'Hafta: araç', 'Hafta: kalan', 'Tatil'],
        ...computed.daily.map((d) => [d.date, d.washedToday, d.arrived, d.expected, d.expected - d.arrived, d.holiday ? 'Evet' : ''])],
      'Araçlar': toSheetRows(computed.stats),
      'Km': [['Plaka', 'Sahibi', 'İlk km', 'Son km', 'Yapılan km', 'Okuma sayısı', 'Son okuma'],
        ...computed.kms.map((k) => [k.plate, k.ownerName, k.firstKm, k.lastKm, k.driven, k.readings, k.lastDate])],
      'Kişiler': [['Kişi', 'Araç', 'Hafta', 'Yıkandığı hafta', 'Yıkanmadığı hafta', 'Yıkanma Oranı (%)'],
        ...computed.owners.map((o) => [o.ownerName, o.vehicles, o.expected, o.arrived, o.missed, Math.round(o.rate * 100)])],
      'Sık Aksatanlar': toSheetRows(computed.worst),
      'Yıkamalar': toVisitRows(computed.inRange, vehicles!),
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
              <div className="muted">Haftalık yıkanma oranı</div>
              <div className="stat g"><b>{computed.washes}</b><span>yıkama yapıldı</span></div>
              <div className="stat r"><b>{computed.never}</b><span>araç hiç yıkanmadı</span></div>
            </div>
          </div>

          <div className="seg no-print">
            {TABS.map(([t, label]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}</button>)}
          </div>

          <div className="card scroll-x" style={{ padding: 8 }}>
            {tab === 'weekly' && (
              <table>
                <thead><tr><th>Hafta</th><th className="num">Araç</th><th className="num">Yıkanan</th><th className="num">Kalan</th><th /></tr></thead>
                <tbody>
                  {computed.weekly.map((w) => (
                    <tr key={w.from}>
                      <td>{`${shortDate(w.from)} – ${shortDate(w.to)}`}<div className="muted">{`${w.washes} yıkama`}</div></td>
                      <td className="num">{w.expected}</td><td className="num">{w.arrived}</td><td className="num">{w.expected - w.arrived}</td>
                      <td className="num"><RateBadge rate={w.expected ? w.arrived / w.expected : 1} /></td>
                    </tr>
                  ))}
                  {computed.weekly.length === 0 && <tr><td colSpan={5} className="empty">Bu aralıkta hafta yok.</td></tr>}
                </tbody>
              </table>
            )}
            {tab === 'daily' && (
              <table>
                <thead><tr><th>Tarih</th><th className="num">Yıkanan</th><th className="num">Hafta</th><th className="num">Kalan</th><th /></tr></thead>
                <tbody>
                  {computed.daily.map((d) => (
                    <tr key={d.date}>
                      <td><Link to={`/gun/${d.date}`}>{shortDate(d.date)}</Link></td>
                      {d.holiday ? <td colSpan={4}><span className="pill gray">Tatil</span></td> : <>
                        <td className="num">{d.washedToday}</td><td className="num">{`${d.arrived}/${d.expected}`}</td>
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
                <thead><tr><th>Plaka</th><th>Sahibi</th><th className="num">Hafta</th><th className="num">Yıkanmadığı hafta</th><th className="num">Oran</th></tr></thead>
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
                <thead><tr><th>Kişi</th><th className="num">Araç</th><th className="num">Hafta</th><th className="num">Yıkanmadığı hafta</th><th className="num">Oran</th></tr></thead>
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
