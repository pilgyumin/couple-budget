import { useEffect, useState } from 'react';
import { clearInboxLog, getOrCreateInboxKey, rotateInboxKey } from '../data/api';
import { useInboxLog } from '../data/hooks';
import { inboxEndpoint } from '../firebase';
import { suggestCategory } from '../lib/categoryRules';
import { timeText, won } from '../lib/format';
import { parseNotification } from '../lib/parser';
import { Card, Page, useApp } from './common';

/** 단축어가 보내는 것과 똑같은 요청 (Firestore REST 형식) */
export function inboxRequestBody(p: { title: string; body: string; key: string; app?: string; sentAt?: Date }) {
  return {
    fields: {
      title: { stringValue: p.title },
      body: { stringValue: p.body },
      key: { stringValue: p.key },
      ...(p.app ? { app: { stringValue: p.app } } : {}),
      sentAt: { timestampValue: (p.sentAt ?? new Date()).toISOString() },
    },
  };
}

export function AutoInputPage({ onBack }: { onBack: () => void }) {
  const { ledger, uid, myName, toast } = useApp();
  const [key, setKey] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const log = useInboxLog(ledger.id) ?? [];
  const url = inboxEndpoint(ledger.id);

  useEffect(() => {
    getOrCreateInboxKey(ledger.id, uid, myName).then(setKey).catch((e) => toast(e.message));
  }, [ledger.id, uid, myName, toast]);

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label}를 복사했어요`);
    } catch {
      prompt(`${label} (길게 눌러 복사하세요)`, text);
    }
  };

  const rotate = async () => {
    setConfirmRotate(false);
    try {
      setKey(await rotateInboxKey(ledger.id, uid, myName));
      toast('새 키를 만들었어요. 단축어의 키도 바꿔 주세요.');
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <Page title="알림으로 자동 입력" onBack={onBack}>
      <Card>
        <p className="small">결제 알림이 오면 아이폰 <b>단축어</b>가 알림 내용을 이 가계부로 보내고, 앱이 금액·가맹점·카테고리를 읽어 자동으로 기록해요.</p>
        <p className="muted small">iOS 27 이상 · 앱을 열 때(또는 열려 있을 때) 처리돼요 · 두 분 중 누가 열어도 돼요</p>
      </Card>

      <div className="group-title">1. 내 단축어에 넣을 값</div>
      <Card className="list">
        <div className="row stacked">
          <span className="muted small">URL</span>
          <code className="mono" data-testid="inbox-url">{url}</code>
          <button className="chip" onClick={() => copy(url, 'URL')}>URL 복사</button>
        </div>
        <div className="row stacked">
          <span className="muted small">내 자동 입력 키 ({myName}) — 다른 사람에게 알려주지 마세요</span>
          <code className="mono" data-testid="inbox-key">{key ?? '만드는 중…'}</code>
          <span className="inline">
            <button className="chip" disabled={!key} onClick={() => key && copy(key, '키')}>키 복사</button>
            {confirmRotate
              ? <button className="chip danger" onClick={rotate}>정말 새로 만들까요? (이전 키는 바로 막혀요)</button>
              : <button className="chip ghost" onClick={() => setConfirmRotate(true)}>키 새로 만들기</button>}
          </span>
        </div>
      </Card>

      <div className="group-title">2. 단축어 만들기 (한 번만)</div>
      <Card>
        <ol className="steps">
          <li>단축어 앱 → <b>자동화</b> → <b>＋</b> → <b>알림</b> 선택</li>
          <li>앱: <b>토스</b> 선택 → <b>즉시 실행</b> 켜기 (카드사 앱·카카오톡도 같은 방법으로 하나씩 추가)</li>
          <li>동작 추가: <b>날짜 형식 지정</b> → 날짜: <b>현재 날짜</b>, 형식: <b>ISO 8601</b>, 시간 포함 켜기</li>
          <li>동작 추가: <b>URL 내용 가져오기</b> → URL에 위의 URL 붙여넣기</li>
          <li>방법: <b>POST</b> · 요청 본문: <b>JSON</b> → 아래 구조대로 항목 추가</li>
        </ol>
        <pre className="json-tree">{`fields  (사전)
 ├ title   (사전)
 │   └ stringValue  (텍스트) = [알림 제목]
 ├ body    (사전)
 │   └ stringValue  (텍스트) = [알림 본문]
 ├ key     (사전)
 │   └ stringValue  (텍스트) = 내 자동 입력 키
 └ sentAt  (사전)
     └ timestampValue (텍스트) = [형식이 지정된 날짜]`}</pre>
        <p className="muted small">카드 승인 <b>문자</b>는 '메시지' 자동화에 같은 동작을 연결하면 돼요. 필터는 걸지 않아도 돼요. 결제 알림이 아닌 건 앱이 무시해요.</p>
        <p className="muted small">배우자는 이 단축어를 iCloud 링크로 받아서 <b>키만 자기 키로</b> 바꾸면 돼요. 자동화(1~2단계)는 각자 만들어야 해요.</p>
      </Card>

      <div className="group-title">3. 테스트</div>
      <SendTest url={url} keyValue={key} />
      <ParserPreview />

      <div className="group-title">최근 받은 알림 (최근 50건, 두 분 공용)</div>
      <Card className="list" >
        {log.length === 0
          ? <div className="row muted small">아직 받은 알림이 없어요.</div>
          : log.map((item) => (
            <div key={item.id} className="row stacked log" data-testid="inbox-log">
              <span className={`log-result ${item.status}`}>{item.result}</span>
              <span className="muted tiny">{timeText(item.sentAt)} · {item.authorName}</span>
              <span className="muted small log-text">{[item.title, item.body].filter(Boolean).join(' | ')}</span>
            </div>
          ))}
        {log.length > 0 && <button className="row danger-text" onClick={() => clearInboxLog(ledger.id).catch((e) => toast(e.message))}>기록 지우기</button>}
      </Card>
    </Page>
  );
}

/** 단축어와 똑같은 요청을 이 기기에서 보내서 전체 경로(서버 규칙 → 처리)를 확인 */
function SendTest({ url, keyValue }: { url: string; keyValue: string | null }) {
  const { toast } = useApp();
  const [title, setTitle] = useState('토스뱅크 체크카드');
  const [body, setBody] = useState('테스트카페에서 1,000원 결제했어요');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!keyValue) return;
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inboxRequestBody({ title, body, key: keyValue })),
      });
      toast(res.ok ? '보냈어요! 잠시 후 아래 "최근 받은 알림"에 결과가 나와요.' : `전송 실패 (${res.status})`);
    } catch (e) {
      toast(`전송 실패: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h3>단축어처럼 보내 보기</h3>
      <p className="muted small">단축어와 똑같은 방식으로 서버에 보내요. 실제로 기록되니 확인 후 지워 주세요.</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="테스트 알림 제목" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} aria-label="테스트 알림 본문" />
      <button className="primary" disabled={busy || !keyValue} onClick={send}>테스트 알림 보내기</button>
    </Card>
  );
}

function ParserPreview() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const result = body.trim() ? parseNotification(title, body) : null;
  const kind = { expense: '지출', income: '수입', cancel: '결제 취소 (기존 기록 삭제)' } as const;

  return (
    <Card>
      <h3>알림 문구로 미리 확인</h3>
      <p className="muted small">알림 내용을 붙여 넣으면 어떻게 읽히는지 보여줘요. 저장되지는 않아요.</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="알림 제목 (예: 토스뱅크 체크카드)" aria-label="미리보기 제목" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="알림 본문" aria-label="미리보기 본문" />
      {result && (
        <div className="preview small" data-testid="parse-preview">
          {result.type === 'ignored'
            ? <div>결과: 무시 ({result.reason})</div>
            : <>
              <div>종류: <b>{kind[result.tx.kind]}</b></div>
              <div>금액: <b>{won(result.tx.amount)}</b></div>
              <div>가맹점: <b>{result.tx.merchant ?? '읽지 못함 → 확인 필요'}</b></div>
              <div>추천 카테고리: <b>{suggestCategory(result.tx.merchant, result.tx.kind === 'income') ?? '없음 (미분류)'}</b></div>
            </>}
        </div>
      )}
    </Card>
  );
}
