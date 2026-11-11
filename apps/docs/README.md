# Loom Docs

팀 워크스페이스에서 리치텍스트 문서를 작성하고 공동 편집하는 문서 앱입니다.

## 주요 기능

- Tiptap 기반 리치텍스트 편집
- Yjs 및 Hocuspocus 실시간 공동 편집
- IndexedDB 오프라인 저장
- 문서별 댓글과 사용자 멘션
- Markdown 및 HTML 임베드
- 문서 아이콘 선택
- 데스크톱 및 모바일 반응형 UI

## 실행

모노레포 루트에서 의존성을 설치한 뒤 실행합니다.

```bash
pnpm --filter @conference/docs dev
```

Hocuspocus 서버를 연결하려면 `NEXT_PUBLIC_HOCUSPOCUS_URL`을 설정하고, 서버 전용 `COLLAB_TOKEN`을 Hocuspocus 서버의 `HOCUSPOCUS_SECRET`과 같은 값으로 설정합니다. Oracle Cloud용 Docker Compose 구성은 `infra/hocuspocus`에 있습니다.

## 인증과 배포 전제

- **이 앱은 인증 프록시 뒤에서만 배포해야 합니다.** 로그인 사용자는 `oai-authenticated-user-id` / `oai-authenticated-user-email` 요청 헤더로만 식별합니다(`app/chatgpt-auth.ts`). 이 헤더는 호스팅 플랫폼의 프록시가 외부에서 들어온 값을 제거한 뒤 직접 주입한다는 전제에서만 신뢰할 수 있습니다.
- 프록시 없이 Worker를 인터넷에 직접 노출하면(예: `wrangler deploy`로 공개 라우트에 연결) 누구나 이 헤더를 위조해 임의 사용자로 로그인할 수 있습니다. 그렇게 배포해야 한다면 앞단에서 `oai-authenticated-user-*` 헤더를 반드시 제거하고 별도 인증을 붙이세요.
- 헤더가 없으면 닫힌 상태로 실패합니다. 페이지는 로그인 경로로 리다이렉트하고 `/api/collaboration-token`은 401을 반환합니다.
- 로컬 개발(`pnpm dev`)에서는 `build/sites-vite-plugin.ts`의 mock 인증이 이 헤더를 대신 채웁니다.

## 공동 편집 토큰

- `COLLAB_TOKEN`은 브라우저로 전달되지 않습니다. `/api/collaboration-token?document=<room>`이 로그인 사용자와 문서 이름에 묶인 HMAC-SHA256 서명 토큰(유효 시간 2분)을 발급하고, Hocuspocus 서버가 서명·만료·문서 이름을 검증합니다.
- 토큰 형식은 `app/collab-token.ts`와 `infra/hocuspocus/server.mjs`에 각각 구현되어 있으므로 한쪽을 바꾸면 다른 쪽도 함께 바꿔야 합니다.
- 문서별 접근 권한 모델은 아직 없습니다. 로그인한 사용자는 워크스페이스의 모든 문서에 대한 토큰을 받을 수 있습니다.
