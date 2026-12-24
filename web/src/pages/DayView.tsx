import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { datesBetween, expectedVehicles, formatPlate, isActiveOn, isExpected, isInService, normalizePlate, returnFromService, sendToService, summarizeDay, addDays, weekStart, weekdayOf } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';
import { useAuth } from '../auth/AuthProvider';
import { useAssignments, useDay, useLocal, useStaffWashers, useStore, useVehicles, useVisits, useWashers } from '../data/StoreContext';
import { AssignSheet } from './AssignSheet';
import type { WashDetails, WasherRef } from '../data/store';
import { washerOf } from '@ayt/shared';
import { Icon } from '../Icon';
import { Ring } from '../Ring';
import { useConfirm } from '../Confirm';
import { CameraButton } from '../CameraButton';
import { ScanSheet } from './ScanSheet';
import { Modal } from '../Modal';
import { WasherPicker } from './WasherPicker';
import { WashCheckSheet } from './WashCheckSheet';
import { FixPlateSheet } from './FixPlateSheet';

const OTHER = '__diger__';
const WD = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const ORPHAN = 'Kayıtlı değil (silinmiş ya da plakası değişmiş)';

export function formatDateTr(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function DayView({ date, editable, isToday }: { date: string; editable: boolean; isToday: boolean }) {
  const store = useStore();
  const { user } = useAuth();
  const vehicles = useVehicles();
  const visits = useVisits(date);
  const day = useDay(date);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'missing' | 'arrived' | 'service'>('missing');
  // kişiye göre süzme: seçili yıkayanın yıkadıkları ve kalan atananları
  const [who, setWho] = useState<string | null>(null);
  const [fixing, setFixing] = useState<{ v: Vehicle; d: string } | null>(null);
  // haftalık sayaç: pazartesiden dünkü güne kadarki kayıtlar bir kez yüklenir, bugünkü canlı kayıtlarla toplanır
  const [pastWeek, setPastWeek] = useState<Visit[] | null>(null);
  useEffect(() => {
    const from = weekStart(date);
    if (from >= date) { setPastWeek([]); return; }
    let live = true;
    setPastWeek(null);
    store.loadRange(from, addDays(date, -1)).then((r) => { if (live) setPastWeek(r.visits); }, () => { if (live) setPastWeek([]); });
    return () => { live = false; };
  }, [store, date]);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ask = useConfirm();
  const washers = useWashers();
  const visitBy = useMemo(() => new Map((visits ?? []).map((v) => [v.plateNorm, v])), [visits]);
  const admin = user?.role === 'admin';
  const staffWashers = useStaffWashers(admin);
  // tablet ortak cihazdır: kilitliyken de tam liste; telefonda yıkayıcı yalnız işini görür
  const fullView = admin || store.kind === 'local';
  const [photo, setPhoto] = useState<File | null>(null);
  const [viewing, setViewing] = useState<{ v: Vehicle; d: string } | null>(null);
  const [assigning, setAssigning] = useState(false);
  const assignments = useAssignments(date);
  const [checking, setChecking] = useState<{ vehicle: Vehicle; washer: WasherRef } | null>(null);
  const local = useLocal();
  // tablette yıkayan, seçili kişidir; diğer sürümlerde giriş yapan kişi
  const currentWasher: WasherRef | null = local
    ? (() => { const w = washers.find((x) => x.uid === local.currentWasher && x.active); return w ? { uid: w.uid, name: w.name } : null; })()
    : user ? { uid: user.uid, name: user.name } : null;

  const expected = useMemo(() => (vehicles ? expectedVehicles(vehicles, day) : []), [vehicles, day]);
  // serviste olanlar: o gün beklenmez, ayrı sekmede görünür
  const inServiceList = useMemo(() => (vehicles ?? []).filter((v) => isActiveOn(v, date) && isInService(v, date)), [vehicles, date]);
  // bugün işaretlenenler (aynı gün ikinci kez işaretlenmez)
  const arrivedSet = useMemo(() => new Set((visits ?? []).map((v) => v.plateNorm)), [visits]);
  // haftalık: her araç haftada bir kez yıkanır, pazartesi sıfırlanır — listeler ve özet haftanın kayıtlarıyla
  const weekVisits = useMemo(() => (pastWeek && visits ? [...pastWeek, ...visits] : null), [pastWeek, visits]);
  const weekBy = useMemo(() => {
    const m = new Map<string, Visit>();
    for (const x of weekVisits ?? []) { const o = m.get(x.plateNorm); if (!o || x.date >= o.date) m.set(x.plateNorm, x); }
    return m;
  }, [weekVisits]);
  const summary = vehicles && weekVisits ? summarizeDay(vehicles, day, weekVisits) : null;

  const qn = normalizePlate(q);
  const suggestions = useMemo(() => {
    if (qn.length < 2) return [];
    const starts = expected.filter((v) => v.plateNorm.startsWith(qn));
    const contains = expected.filter((v) => !v.plateNorm.startsWith(qn) && v.plateNorm.includes(qn));
    return [...starts, ...contains].slice(0, 5);
  }, [expected, qn]);

  async function mark(v: Vehicle) {
    if (!user) return;
    setQ('');
    inputRef.current?.focus();
    if (arrivedSet.has(v.plateNorm)) return setMsg({ kind: 'warn', text: `${v.plate} zaten işaretli.` });
    if (!currentWasher) return setMsg({ kind: 'warn', text: 'Önce yıkayanı seçin.' });
    setMsg(null);
    setChecking({ vehicle: v, washer: currentWasher });
  }

  /** Kontrol ekranında "Yıkamayı tamamla" basılınca: kayıt yazılır (hata olursa ekran açık kalır) */
  async function complete(details: WashDetails) {
    if (!user || !checking) return;
    const { vehicle, washer } = checking;
    await store.markArrived(date, vehicle.plateNorm, user.uid, washer, details);
    setChecking(null);
    setMsg({ kind: 'ok', text: `${vehicle.plate} yıkandı olarak işaretlendi.` });
  }

  async function unmark(v: Vehicle) {
    if (!user || !(await ask(`${v.plate} için "yıkandı" işareti kaldırılsın mı?`))) return;
    try {
      await store.unmarkArrived(date, v.plateNorm, user.uid);
    } catch {
      setMsg({ kind: 'warn', text: `${v.plate} için değişiklik kaydedilemedi.` });
    }
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const exact = expected.find((v) => v.plateNorm === qn) ?? (suggestions.length === 1 ? suggestions[0] : undefined);
    if (exact) return void mark(exact);
    const known = vehicles?.find((v) => v.plateNorm === qn);
    if (known && isActiveOn(known, date) && isInService(known, date)) setMsg({ kind: 'warn', text: 'Bu araç serviste.' });
    else if (known && !isExpected(known, date)) setMsg({ kind: 'warn', text: isToday ? 'Bu araç pasif.' : 'Bu araç bu tarihte pasifti.' });
    else if (known && day.holiday) setMsg({ kind: 'warn', text: 'Bu gün tatil olarak işaretli.' });
    else if (!known && qn.length >= 5) setMsg({ kind: 'warn', text: 'Bu plaka kayıtlı değil.' });
  }

  async function toService(v: Vehicle, back: boolean) {
    if (!back && !(await ask(`${v.plate} servise gönderilsin mi? Servisten dönene kadar yıkama listesinde görünmez.`))) return;
    try {
      await store.saveVehicle(back ? returnFromService(v, date) : sendToService(v, date));
      setMsg({ kind: 'ok', text: back ? `${v.plate} servisten döndü.` : `${v.plate} serviste olarak işaretlendi.` });
    } catch {
      setMsg({ kind: 'warn', text: `${v.plate} için değişiklik kaydedilemedi.` });
    }
  }

  if (!summary) return <p className="muted center">Yükleniyor…</p>;
  const missingList = expected.filter((v) => !weekBy.has(v.plateNorm));
  // yıkananlar: bu hafta kaydı olan her araç
  // kaydı silinmiş ya da plakası değişmiş araca ait yıkama da listede görünür (sayılar tutarlı kalır)
  const known = new Set((vehicles ?? []).map((v) => v.plateNorm));
  const orphans: Vehicle[] = [...weekBy.values()].filter((x) => !known.has(x.plateNorm)).map((x) => ({
    plateNorm: x.plateNorm, plate: formatPlate(x.plateNorm), ownerName: ORPHAN, ownerPhone: '', washDays: [], note: '',
    active: false, createdDate: date, deactivatedDate: null,
  }));
  const arrivedList = [...(vehicles ?? []).filter((v) => weekBy.has(v.plateNorm)), ...orphans];
  // bugün yıkadıkları (özet satırı) ve bu hafta listede görünenler (kişi düğmeleri listeyle tutarlı)
  const washedBy = (uid: string) => (visits ?? []).filter((x) => washerOf(x) === uid).length;
  const weekCount = (uid: string) => arrivedList.filter((v) => { const x = weekBy.get(v.plateNorm); return !!x && washerOf(x) === uid; }).length;
  const leftFor = (uid: string) => missingList.filter((v) => assignments.get(v.plateNorm)?.uid === uid).length;
  const assignedPlates = (uid: string) => [...assignments].filter(([, w]) => w.uid === uid).map(([p]) => p);
  /** [atananların durumu, günün toplamı]: atanan araçlar ile kişinin o gün yıkadığı tüm araçlar ayrı gösterilir */
  const tally = (uid: string, name: string | null): [string, string | null] => {
    const plates = assignedPlates(uid); const a = plates.length;
    const aw = plates.filter((p) => weekBy.has(p)).length; const w = washedBy(uid); const l = leftFor(uid);
    const total = name ? `Bugün toplam ${w} araç yıkadı` : `Bugün toplam ${w} araç yıkadınız`;
    if (a === 0) return [name ? `${name}: ${total.toLocaleLowerCase('tr')}` : total, null];
    return [name ? `${name}: atanan ${a} araçtan ${aw} yıkandı · ${l} kaldı` : `Size atanan ${a} araç: ${aw} yıkandı · ${l} kaldı`, total];
  };
  const people = fullView
    ? staffWashers.filter((w) => w.active || weekCount(w.uid) > 0).map((w) => ({ uid: w.uid, label: w.name, name: w.name }))
    : user ? [{ uid: user.uid, label: 'Ben', name: user.name }] : [];
  const picked = people.find((p) => p.uid === who) ?? null;
  // listedeki yıkamacılara ait olmayan yıkamalar (yetkili, silinmiş/pasif kişi): ayrı düğmede sayılır, toplam tutar
  const listed = new Set(people.map((p) => p.uid));
  const isOther = (x: { plateNorm: string }) => { const vis = weekBy.get(x.plateNorm); return !!vis && !listed.has(washerOf(vis)); };
  const otherCount = fullView ? arrivedList.filter(isOther).length : 0;
  const otherPicked = fullView && who === OTHER && otherCount > 0;
  const missingShown = otherPicked ? [] : picked ? missingList.filter((v) => assignments.get(v.plateNorm)?.uid === picked.uid) : missingList;
  const arrivedShown = otherPicked ? arrivedList.filter(isOther)
    : picked ? arrivedList.filter((v) => { const x = weekBy.get(v.plateNorm); return !!x && washerOf(x) === picked.uid; }) : arrivedList;
  const shown = tab === 'missing' ? missingShown : tab === 'arrived' ? arrivedShown : inServiceList;
  /** [haftalık toplam, günlere göre] — pazartesi sıfırlanır */
  const weekly = (uid: string, name: string | null): [string, string] | null => {
    if (!pastWeek || !visits) return null;
    const days = datesBetween(weekStart(date), date);
    const per = days.map((d) => (d === date ? visits : pastWeek).filter((x) => x.date === d && washerOf(x) === uid).length);
    const total = per.reduce((a, b) => a + b, 0);
    return [name ? `Bu hafta toplam ${total} araç yıkadı` : `Bu hafta toplam ${total} araç yıkadınız`, days.map((d, i) => `${WD[weekdayOf(d)]} ${per[i]}`).join(' · ')];
  };
  const mySum = !fullView && user ? tally(user.uid, null) : null;
  const myWeek = !fullView && user ? weekly(user.uid, null) : null;
  const serviceDays = (v: Vehicle) => {
    const since = v.atServiceSince && v.atServiceSince <= date ? v.atServiceSince : v.atServicePeriods?.find((p) => date >= p.from && date <= p.to)?.from ?? date;
    const n = datesBetween(since, date).length - 1;
    return n === 0 ? (isToday ? 'Bugün servise gitti' : 'Bu gün servise gitti') : `${n} gündür serviste`;
  };
  // personel: atama yapıldıysa yalnız kendine atananlar ve atanmamışlar (yıkandıkça düşer)
  const grouped = !fullView && !picked && tab === 'missing' && assignments.size > 0 && user
    ? { mine: missingList.filter((v) => assignments.get(v.plateNorm)?.uid === user.uid), free: missingList.filter((v) => !assignments.has(v.plateNorm)) }
    : null;

  const renderRow = (v: Vehicle) => (
              <div className="item" key={v.plateNorm}>
                <span className="plate">{formatPlate(v.plateNorm)}</span>
                <div className="main">
                  <div className="sub" style={{ marginTop: 0 }}>{v.ownerName || '—'}</div>
                  {tab === 'service' && <div className="sub">{serviceDays(v)}</div>}
                  {admin && tab === 'missing' && assignments.get(v.plateNorm) && <div className="sub washer">→ {assignments.get(v.plateNorm)!.name}</div>}
                  {tab === 'arrived' && weekBy.get(v.plateNorm) && (() => {
                    const vis = weekBy.get(v.plateNorm)!;
                    const earlier = vis.date !== date;
                    const who = vis.washedByName || washers.find((w) => w.uid === washerOf(vis))?.name || '—';
                    const at = vis.markedAt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
                    // haftanın önceki bir gününde yıkandıysa gün adıyla yalnız gösterilir (düzenleme o günün ekranından)
                    if (earlier) return <div className="sub washer">{`${WD[weekdayOf(vis.date)]} · ${who} · ${at}`}</div>;
                    return admin && editable ? (
                      <select className="inline-select" aria-label={`${v.plate} yıkayan`} value={washerOf(vis)}
                        onChange={(e) => { const w = washers.find((x) => x.uid === e.target.value); if (w && user) store.setWasher(date, v.plateNorm, { uid: w.uid, name: w.name }, user.uid).catch(() => setMsg({ kind: 'warn', text: 'Yıkayan değiştirilemedi.' })); }}>
                        {!washers.some((w) => w.uid === washerOf(vis)) && <option value={washerOf(vis)}>{who}</option>}
                        {washers.map((w) => <option key={w.uid} value={w.uid}>{w.name} · {at}</option>)}
                      </select>
                    ) : <div className="sub washer">{who} · {at}</div>;
                  })()}
                </div>
                {tab === 'missing' && fullView && v.ownerPhone && (
                  <a className="btn small" href={`tel:${v.ownerPhone}`} aria-label={`${v.ownerName} ara`}><Icon name="phone" size={16} /></a>
                )}
                {admin && editable && isToday && tab === 'missing' && (
                  <button className="btn small" onClick={() => toService(v, false)} aria-label={`${v.plate} servise gönder`} title="Servise gönder"><Icon name="wrench" size={16} /></button>
                )}
                {editable && tab === 'missing' && <button className="btn small primary" onClick={() => mark(v)}>Yıkandı</button>}
                {admin && editable && isToday && tab === 'service' && v.atServiceSince && (
                  <button className="btn small primary" onClick={() => toService(v, true)} aria-label={`${v.plate} servisten döndü`}>Servisten döndü</button>
                )}
                {admin && tab === 'arrived' && weekBy.get(v.plateNorm)?.hasPhoto && store.loadPhoto && (
                  <button className="btn small" onClick={() => setViewing({ v, d: weekBy.get(v.plateNorm)!.date })} aria-label={`${v.plate} fotoğrafı`}><Icon name="camera" size={16} /></button>
                )}
                {editable && tab === 'arrived' && store.moveVisit && weekBy.get(v.plateNorm) && (visitBy.get(v.plateNorm)
                  ? (fullView || visitBy.get(v.plateNorm)?.markedBy === user?.uid)
                  : admin) && (
                  <button className="btn small" onClick={() => setFixing({ v, d: weekBy.get(v.plateNorm)!.date })} aria-label={`${v.plate} plakasını düzelt`} title="Plakayı düzelt"><Icon name="edit" size={16} /></button>
                )}
                {editable && tab === 'arrived' && visitBy.get(v.plateNorm) && (fullView || visitBy.get(v.plateNorm)?.markedBy === user?.uid) && (
                  <button className="btn small" onClick={() => unmark(v)} aria-label="Geri al"><Icon name="undo" size={16} /></button>
                )}
              </div>
  );

  return (
    <div>
      <div className="page-head">
        <div><h1>{isToday ? 'Bugün' : 'Gün detayı'}</h1><div className="sub-title">{formatDateTr(date)}</div></div>
      </div>
      {day.holiday ? (
        <div className="notice" style={{ margin: '0 0 12px' }}>{isToday ? 'Bugün tatil olarak işaretli.' : 'Bu gün tatil olarak işaretli.'}</div>
      ) : (
        <div className="hero">
          <Ring value={summary.expected ? summary.arrived / summary.expected : 0} />
          <div className="nums">
            <div className="muted">Bu hafta</div>
            <div className="sr-only">{`Bu hafta ${summary.arrived} / ${summary.expected} yıkandı`}</div>
            <div className="stat g" aria-hidden="true"><b>{summary.arrived}</b><span>yıkandı</span></div>
            <div className="stat r" aria-hidden="true"><b>{summary.expected - summary.arrived}</b><span>yıkanmadı</span></div>
            {summary.inService > 0 && <div className="stat s"><b aria-hidden="true">{summary.inService}</b><span aria-hidden="true">serviste</span><span className="sr-only">{`${summary.inService} serviste`}</span></div>}
            <div className="muted">{`Toplam ${summary.expected} araç${summary.inService > 0 ? ' (serviste olanlar hariç)' : ''}`}</div>
            {arrivedList.length > summary.arrived && (
              <div className="muted">{`Ayrıca liste dışı ${arrivedList.length - summary.arrived} araç yıkandı · toplam ${arrivedList.length}`}</div>
            )}
            <div className="muted">{`Bugün ${summary.washedToday} araç yıkandı`}</div>
          </div>
        </div>
      )}

      {editable && !day.holiday && <WasherPicker />}
      {editable && !day.holiday && (
        <div className="plate-input">
          <span className="kb"><Icon name="keyboard" size={20} /></span>
          <input ref={inputRef} aria-label="Plaka yazın" placeholder="ya da plakayı yazın" value={q}
            autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
            onChange={(e) => { setQ(e.target.value); setMsg(null); }} onKeyDown={onKey} />
          {suggestions.length > 0 && (
            <div className="suggest" role="listbox">
              {suggestions.map((v) => (
                <button key={v.plateNorm} role="option" aria-selected={false} className={arrivedSet.has(v.plateNorm) ? 'done' : ''}
                  onClick={() => mark(v)}>
                  <span className="plate">{v.plate}</span>
                  <span className="sub" style={{ margin: 0, flex: 1 }}>{v.ownerName}</span>
                  {arrivedSet.has(v.plateNorm) ? <span className="pill green">yıkandı</span> : <span className="pill gray">işaretle</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {msg && <p className={msg.kind === 'ok' ? 'ok-notice' : 'notice'} style={{ margin: '10px 0' }} role="status">{msg.text}</p>}

      {!day.holiday && (
        <>
          {admin && editable && store.assign && (
            <button className="btn block" style={{ marginBottom: 10 }} onClick={() => setAssigning(true)}>Araç ata</button>
          )}
          {mySum && <div className="my-sum" role="status">{mySum[0]}{mySum[1] && <div className="my-sum-total">{mySum[1]}</div>}{myWeek && <WeekLine w={myWeek} />}</div>}
          {people.length > 0 && (
            <div className="chips" aria-label="Kişiye göre süz">
              <button className={!picked && !otherPicked ? 'chip on' : 'chip'} aria-pressed={!picked && !otherPicked} onClick={() => setWho(null)}>{fullView ? `Herkes (${arrivedList.length})` : 'Herkes'}</button>
              {people.map((p) => (
                <button key={p.uid} className={picked?.uid === p.uid ? 'chip on' : 'chip'} aria-pressed={picked?.uid === p.uid}
                  onClick={() => setWho(p.uid)}>{`${p.label} (${weekCount(p.uid)})`}</button>
              ))}
              {otherCount > 0 && (
                <button className={otherPicked ? 'chip on' : 'chip'} aria-pressed={otherPicked}
                  onClick={() => setWho(OTHER)}>{`Yetkili / diğer (${otherCount})`}</button>
              )}
            </div>
          )}
          {otherPicked && (
            <div className="my-sum" role="status">{`Yetkililer ve listede olmayan kişiler: bugün toplam ${otherCount} araç yıkandı`}</div>
          )}
          {picked && fullView && (
            <div className="my-sum" role="status">{(() => { const [a, b] = tally(picked.uid, picked.name); const wk = weekly(picked.uid, picked.name); return <>{a}{b && <div className="my-sum-total">{b}</div>}{wk && <WeekLine w={wk} />}</>; })()}</div>
          )}
          <div className="seg">
            <button className={tab === 'missing' ? 'on' : ''} onClick={() => setTab('missing')}>Yıkanmayanlar ({missingShown.length})</button>
            <button className={tab === 'arrived' ? 'on' : ''} onClick={() => setTab('arrived')}>Yıkananlar ({arrivedShown.length})</button>
            {fullView && inServiceList.length > 0 && (
              <button className={tab === 'service' ? 'on' : ''} onClick={() => setTab('service')}>Serviste ({inServiceList.length})</button>
            )}
          </div>
          <div className="list">
            {grouped ? (
              <>
                <h3 className="list-h">Bana atanan araçlar ({grouped.mine.length} kaldı)</h3>
                {grouped.mine.length === 0 && <div className="empty">{assignedPlates(user!.uid).length ? `Size atanan ${assignedPlates(user!.uid).length} aracın hepsi yıkandı 🎉` : 'Size bugün araç atanmadı.'}</div>}
                {grouped.mine.sort((a, b) => a.plateNorm.localeCompare(b.plateNorm)).map(renderRow)}
                {grouped.free.length > 0 && <h3 className="list-h">Atanmamış ({grouped.free.length})</h3>}
                {grouped.free.sort((a, b) => a.plateNorm.localeCompare(b.plateNorm)).map(renderRow)}
              </>
            ) : shown.sort((a, b) => a.plateNorm.localeCompare(b.plateNorm)).map(renderRow)}
            {shown.length === 0 && (
              <div className="empty">{tab === 'missing' ? (picked ? 'Bu kişiye atanıp yıkanmamış araç yok.' : summary.expected ? 'Tüm araçlar yıkandı 🎉' : 'Bu gün beklenen araç yok.') : tab === 'arrived' ? 'Henüz yıkanan yok.' : 'Serviste araç yok.'}</div>
            )}
          </div>
        </>
      )}
      {editable && !day.holiday && <CameraButton onPhoto={setPhoto} />}
      {assigning && <AssignSheet date={date} vehicles={missingList} onClose={() => setAssigning(false)} />}
      {viewing && <PhotoView date={viewing.d} vehicle={viewing.v} onClose={() => setViewing(null)} />}
      {fixing && user && store.moveVisit && (
        <FixPlateSheet from={fixing.v.plateNorm} date={fixing.d} vehicles={vehicles ?? []} washed={new Set(weekBy.keys())} onClose={() => setFixing(null)}
          onMove={async (to) => {
            await store.moveVisit!(fixing.d, fixing.v.plateNorm, to.plateNorm, user.uid);
            if (fixing.d !== date) setPastWeek((p) => (p ?? []).map((x) => x.date === fixing.d && x.plateNorm === fixing.v.plateNorm ? { ...x, plateNorm: to.plateNorm } : x));
            setFixing(null);
            setMsg({ kind: 'ok', text: `${formatPlate(fixing.v.plateNorm)} → ${to.plate} olarak düzeltildi.` });
          }}
          onRenameVehicle={admin && store.renameVehicle && (vehicles ?? []).some((x) => x.plateNorm === fixing.v.plateNorm) ? async (to) => {
            const old = (vehicles ?? []).find((x) => x.plateNorm === fixing.v.plateNorm)!;
            await store.renameVehicle!(old.plateNorm, { ...old, plateNorm: to, plate: formatPlate(to) });
            setPastWeek((p) => (p ?? []).map((x) => x.plateNorm === old.plateNorm ? { ...x, plateNorm: to } : x));
            setFixing(null);
            setMsg({ kind: 'ok', text: `${old.plate} → ${formatPlate(to)} olarak düzeltildi.` });
          } : undefined} />
      )}
      {photo && vehicles && (
        <ScanSheet photo={photo} date={date} isToday={isToday} expected={expected} vehicles={vehicles} arrived={arrivedSet}
          onMark={async (v, washer) => { setChecking({ vehicle: v, washer }); }} onClose={() => setPhoto(null)}
          onRetake={() => { setPhoto(null); setTimeout(() => (document.querySelector('input[aria-label="Plakayı çek"]') as HTMLInputElement | null)?.click(), 0); }} />
      )}
      {checking && (
        <WashCheckSheet vehicle={checking.vehicle} washer={checking.washer} date={date}
          onDone={complete} onClose={() => { setChecking(null); inputRef.current?.focus(); }} />
      )}
    </div>
  );
}

/** Yönetici: yıkanmış aracın fotoğrafı (yalnız açılınca indirilir) */
function PhotoView({ date, vehicle, onClose }: { date: string; vehicle: Vehicle; onClose: () => void }) {
  const store = useStore();
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    store.loadPhoto!(date, vehicle.plateNorm).then((d) => { if (live) setSrc(d); }, () => { if (live) setSrc(null); });
    return () => { live = false; };
  }, [store, date, vehicle.plateNorm]);
  const title = `${vehicle.plate} yıkama fotoğrafı`;
  return (
    <Modal title={title} onClose={onClose}>
      {src === undefined && <p className="muted center"><span className="spinner" /> Yükleniyor…</p>}
      {src === null && <p className="notice">Fotoğraf saklama süresi dolduğu için silindi.</p>}
      {src && <img className="photo-view" src={src} alt={title} />}
    </Modal>
  );
}

function WeekLine({ w }: { w: [string, string] }) {
  return <div className="my-sum-week"><div>{w[0]}</div><div className="my-sum-days">{w[1]}</div></div>;
}
