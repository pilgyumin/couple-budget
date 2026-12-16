import {
  createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { useState, type FormEvent } from 'react';
import { saveProfile } from '../data/api';
import { auth } from '../firebase';

function authErrorText(e: unknown): string {
  const code = e instanceof FirebaseError ? e.code : '';
  switch (code) {
    case 'auth/invalid-email': return '이메일 형식이 올바르지 않아요.';
    case 'auth/email-already-in-use': return '이미 가입된 이메일이에요. 로그인해 주세요.';
    case 'auth/weak-password': return '비밀번호는 6자 이상으로 해 주세요.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return '이메일 또는 비밀번호가 맞지 않아요.';
    case 'auth/too-many-requests': return '시도가 너무 많아요. 잠시 후 다시 해 주세요.';
    case 'auth/network-request-failed': return '인터넷 연결을 확인해 주세요.';
    default: return e instanceof Error ? e.message : '문제가 생겼어요.';
  }
}

export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'signup' && !name.trim()) return setMessage('가계부에 표시될 이름을 입력해 주세요. 이미 가입했다면 아래 "로그인"을 눌러 주세요.');
    if (!email.trim()) return setMessage('이메일을 입력해 주세요.');
    if (password.length < 6) return setMessage('비밀번호는 6자 이상이어야 해요.');
    setBusy(true);
    setMessage(null);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await saveProfile(cred.user.uid, { name: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setMessage(authErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) return setMessage('비밀번호를 재설정할 이메일을 먼저 입력해 주세요.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMessage('비밀번호 재설정 메일을 보냈어요.');
    } catch (err) {
      setMessage(authErrorText(err));
    }
  };

  return (
    <div className="auth">
      <div className="auth-hero">
        <img src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" width={88} height={88} />
        <h1>우리 가계부</h1>
        <p>둘이 함께 쓰는 가계부</p>
      </div>
      <form className="card form" onSubmit={submit} noValidate>
        {mode === 'signup' && (
          <label>
            <span>가계부에 표시될 내 이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 남편, 아내, 지민" required autoComplete="nickname" />
          </label>
        )}
        <label>
          <span>이메일</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" inputMode="email" />
        </label>
        <label>
          <span>비밀번호</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        </label>
        {message && <p className="form-message">{message}</p>}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? '잠시만요…' : mode === 'signup' ? '가입하고 시작하기' : '로그인'}
        </button>
        <div className="auth-links">
          <button type="button" className="link" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setMessage(null); }}>
            {mode === 'signup' ? '이미 계정이 있어요 · 로그인' : '처음이에요 · 가입하기'}
          </button>
          {mode === 'login' && <button type="button" className="link" onClick={resetPassword}>비밀번호를 잊었어요</button>}
        </div>
      </form>
      <p className="footnote">두 분이 각자 가입한 뒤, 한 분이 만든 가계부에 초대 코드로 들어오면 함께 쓸 수 있어요.</p>
    </div>
  );
}
