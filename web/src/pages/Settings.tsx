import { useEffect, useState, type FormEvent } from 'react';
import type { Role } from '@ayt/shared';
import { formatPhone, normalizePhone } from '@ayt/shared';
import { useAuth } from '../auth/AuthProvider';
import { useSettings, useStore } from '../data/StoreContext';
import type { AppUser } from '../data/store';
import { PUSH_MESSAGES, pushSupport } from '../lib/push';
import { Icon } from '../Icon';
import { Modal } from '../Modal';
import { useConfirm } from '../Confirm';
import { formatDateTr } from './DayView';
import { LocalSettings } from './LocalSettings';
import { IS_NATIVE_APP } from '../data/createStore';
import { ChecklistCard } from './ChecklistCard';
import { ServiceCard } from './ServiceCard';
import { PhotoRetentionCard } from './PhotoRetentionCard';
import { LogoCard } from './LogoCard';

const ROLE_LABEL: Record<Role, string> = { admin: 'Yetkili', staff: 'Personel' };

export function Settings() {
  const store = useStore();
  const { user } = useAuth();
  const settings = useSettings();
  const [time, setTime] = useState('');
  const [holidays, setHolidays] = useState<string[]>([]);
  const [newHoliday, setNewHoliday] = useState('');
  const [users, setUsers] = useState<AppUser[]>([]);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState('');
  const [notice, setNotice] = useState('');
  const ask = useConfirm();
  const [pushMsg, setPushMsg] = useState(() => (store.kind === 'local' ? '' : PUSH_MESSAGES[pushSupport()]));

  useEffect(() => { if (settings) setTime(settings.notifyTime); }, [settings]);
  useEffect(() => { store.listHolidays().then(setHolidays); if (store.kind !== 'local') store.listUsers().then(setUsers); }, [store]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 4000); return () => clearTimeout(t); }, [toast]);

  async function saveTime(e: FormEvent) {
    e.preventDefault();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return setToast('Saat SS:DD biçiminde olmalı (ör. 18:00).');
    if (time > '23:45') return setToast('Bildirim saati en geç 23:45 olabilir.');
    await store.saveSettings({ notifyTime: time });
    setToast('Bildirim saati kaydedildi.');
  }

  async function addHoliday(e: FormEvent) {
    e.preventDefault();
    if (!newHoliday) return;
    await store.setHoliday(newHoliday, true);
    setHolidays(await store.listHolidays());
    setNewHoliday('');
  }

  async function removeHoliday(d: string) {
    await store.setHoliday(d, false);
    setHolidays(await store.listHolidays());
  }

  async function enablePush() {
    if (!user) return;
    try { await store.enablePush(user.uid); setPushMsg('Bildirimler bu cihazda açık.'); }
    catch (e) { setPushMsg((e as Error).message); }
  }

  async function simulate() {
    const text = await store.simulateEndOfDay?.();
    if (text) setNotice(text);
  }

  async function removeAccess(u: AppUser) {
    if (!(await ask(`${u.name} artık uygulamaya giremesin mi? Geçmiş kayıtları raporlarda kalır.`))) return;
    try { await store.removeAccess!(u.uid); setUsers(await store.listUsers()); setToast(`${u.name} için erişim kaldırıldı.`); }
    catch (e) { setToast((e as Error).message); }
  }

  const [renaming, setRenaming] = useState<AppUser | null>(null);
  async function changeRole(u: AppUser, role: Role) {
    await store.setRole(u.uid, role);
    setUsers(await store.listUsers());
  }

  return (
    <div>
      <div className="page-head"><div><h1>Ayarlar</h1><div className="sub-title">Bildirimler, kontrol listesi, tatiller ve personel</div></div></div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}><Icon name="bell" /> Bildirimler</h2>
        <form onSubmit={saveTime} className="row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: 1, margin: 0 }}>Gün sonu bildirim saati
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <button className="btn">Saati kaydet</button>
        </form>
        {store.kind === 'local' ? (
          <p className="muted">Bu saatte, o gün yıkanmayan araç sayısı bu cihazda bildirim olarak çıkar.</p>
        ) : (
          <>
            <p className="muted">Bu saatte, o gün yıkanmayan araç sayısı yetkililerin telefonuna bildirim olarak gider.</p>
            {IS_NATIVE_APP ? (
              <p className="muted">Bildirim, yöneticilerin telefonuna gelir (en fazla ~30 dk gecikmeyle). İzin istendiyse "İzin ver" deyin.</p>
            ) : (
              <>
                <p className="muted">{pushMsg}</p>
                <button className="btn primary" onClick={enablePush}>Bu cihazda bildirimleri aç</button>
              </>
            )}
          </>
        )}
        {store.simulateEndOfDay && (
          <button className="btn block" onClick={simulate}>Gün sonu bildirimini şimdi dene</button>
        )}
      </div>

      <ChecklistCard />
      <ServiceCard />
      {store.loadPhoto && <PhotoRetentionCard />}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Tatil günleri</h2>
        <p className="muted">Tatil günlerinde hiçbir araç "yıkanmadı" sayılmaz ve bildirim gönderilmez.</p>
        <form onSubmit={addHoliday} className="row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: 1, margin: 0 }}>Tatil günü ekle
            <input type="date" value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} />
          </label>
          <button className="btn">Tatil ekle</button>
        </form>
        <div className="list" style={{ marginTop: 10, boxShadow: 'none', border: '1px solid var(--line)' }}>
          {holidays.map((d) => (
            <div className="item" key={d}>
              <div className="main">{formatDateTr(d)}</div>
              <button className="btn small danger" onClick={() => removeHoliday(d)}>Kaldır</button>
            </div>
          ))}
          {holidays.length === 0 && <div className="empty">Tatil günü yok.</div>}
        </div>
      </div>

      {store.kind !== 'local' && <LogoCard />}

      {store.kind === 'local' ? <LocalSettings onToast={setToast} /> : (
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Personel ve kullanıcılar</h2><span className="spacer" />
          <button className="btn small primary" onClick={() => setAdding(true)}>Kullanıcı ekle</button>
        </div>
        <div className="list" style={{ marginTop: 10, boxShadow: 'none', border: '1px solid var(--line)' }}>
          {users.map((u) => (
            <div className="item user-row" key={u.uid}>
              <div className="main">
                <div className="user-name">{u.name}</div>
                {u.phone ? <div className="sub">{formatPhone(u.phone)}</div> : u.email ? <div className="sub">{u.email}</div> : null}
                {u.pendingPhone && !u.phoneError && <div className="sub"><span className="pill amber">Yeni numara bekliyor: {formatPhone(u.pendingPhone)}</span></div>}
                {u.phoneError && <div className="sub"><span className="pill red">Numara değişmedi: {u.phoneError}</span></div>}
              </div>
              <div className="user-actions">
                <select value={u.role} disabled={u.uid === user?.uid}
                  aria-label={`${u.name} rolü`} onChange={(e) => changeRole(u, e.target.value as Role)}>
                  <option value="staff">{ROLE_LABEL.staff}</option>
                  <option value="admin">{ROLE_LABEL.admin}</option>
                </select>
                {store.renameUser && (
                  <button className="btn small" aria-label={`${u.name} düzenle`} onClick={() => setRenaming(u)}>Düzenle</button>
                )}
                {store.removeAccess && u.uid !== user?.uid && (
                  <button className="btn small danger" onClick={() => removeAccess(u)}>Erişimi kaldır</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {store.kind === 'demo' && 'reset' in store && (
        <button className="btn danger block" onClick={async () => { if (await ask('Demo verileri baştan oluşturulsun mu?')) (store as unknown as { reset(): void }).reset(); }}>
          Demo verilerini sıfırla
        </button>
      )}

      {renaming && (
        <EditUser user={renaming} onClose={() => setRenaming(null)}
          onSave={async (name, phone) => {
            if (name !== renaming.name) await store.renameUser!(renaming.uid, name);
            if (phone) await store.changePhone!(renaming.uid, phone);
            setUsers(await store.listUsers());
            setToast(phone && store.kind !== 'demo' ? 'Kaydedildi. Yeni numara en geç 30 dakika içinde geçerli olur.' : 'Kaydedildi.');
          }} />
      )}
      {adding && <AddUser onClose={() => setAdding(false)} onDone={async () => { setUsers(await store.listUsers()); setToast('Kullanıcı oluşturuldu.'); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
      {notice && (
        <div className="push-card" role="status" onClick={() => setNotice('')}>
          <div className="push-app"><Icon name="drop" size={14} /> Vakıf Katılım Yıkama Takip · şimdi</div>
          <b>Günlük yıkama özeti</b>
          <div>{notice}</div>
          <div className="push-hint">Gerçek uygulamada bu bildirim yetkilinin telefonuna gelir; dokununca yıkanmayanlar listesi açılır.</div>
        </div>
      )}
    </div>
  );
}

function AddUser({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('staff');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) return setError('Şifre en az 6 karakter olmalı.');
    setBusy(true);
    try { await store.createUser({ name: name.trim(), login: login.trim(), password, role }); await onDone(); onClose(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Kullanıcı ekle" onClose={onClose}>
      <form onSubmit={submit}>
        <label>Ad soyad<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label>Telefon numarası<input type="text" inputMode="tel" placeholder="05xx xxx xx xx" value={login} onChange={(e) => setLogin(e.target.value)} required /></label>
        <label>Geçici şifre<input value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <label>Rol
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="staff">Personel — giriş yapar, araç işaretler</option>
            <option value="admin">Yetkili — her şey + raporlar + bildirim</option>
          </select>
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy}>Oluştur</button>
      </form>
    </Modal>
  );
}

function EditUser({ user, onSave, onClose }: {
  user: AppUser; onSave: (name: string, phone: string | null) => Promise<void>; onClose: () => void;
}) {
  const store = useStore();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.pendingPhone ?? user.phone ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return setError('Ad boş olamaz');
    let p: string | null = null;
    if (phone.trim() && phone.trim() !== (user.pendingPhone ?? user.phone ?? '')) {
      p = normalizePhone(phone);
      if (!p) return setError('Telefon numarası geçersiz (05XX XXX XX XX).');
      if (p === user.phone) p = null;
    }
    setBusy(true);
    try {
      if (p) {
        const others = (await store.listUsers()).filter((u) => u.uid !== user.uid);
        if (others.some((u) => u.phone === p || u.pendingPhone === p)) { setBusy(false); return setError('Bu numara başka bir kullanıcıda kayıtlı.'); }
      }
      await onSave(n, p); onClose();
    } catch { setError('Kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.'); setBusy(false); }
  }
  return (
    <Modal title="Kullanıcıyı düzenle" onClose={onClose}>
      <form onSubmit={submit}>
        <label>Ad soyad<input value={name} onChange={(e) => { setName(e.target.value); setError(''); }} /></label>
        {store.changePhone && (
          <label>Telefon<input type="tel" inputMode="tel" value={phone} placeholder="05xx xxx xx xx"
            onChange={(e) => { setPhone(e.target.value); setError(''); }} /></label>
        )}
        {store.changePhone && store.kind !== 'demo' && (
          <p className="muted">Telefon numarası giriş bilgisidir: yeni numara en geç 30 dakika içinde geçerli olur, şifre aynı kalır. O zamana kadar eski numarayla giriş yapılır.</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy}>Kaydet</button>
      </form>
    </Modal>
  );
}
