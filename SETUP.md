# CI/CD Setup

## GitHub Environments

Settings > Environments에서 다음 environment를 생성한다:

- `firestore` (공용 Firestore 규칙/인덱스 배포)
- `hub`
- `registration`
- `checkin`
- `apply`
- `inventory`
- `finance`

`finance`를 제외한 나머지는 모두 Firebase 프로젝트 `checkin-ba4b8`을 사용하므로 같은 값을 등록한다.

## Secrets

각 environment에 **같은 이름, 다른 값**으로 등록한다:

| Secret                              | 용도                                   |
| ----------------------------------- | -------------------------------------- |
| `GCP_SA_KEY`                        | GCP 서비스 계정 키 (JSON)              |
| `FIREBASE_PROJECT_ID`               | `firebase-tools deploy --project` 대상 |
| `VITE_FIREBASE_API_KEY`             | Vite 빌드 환경변수                     |
| `VITE_FIREBASE_AUTH_DOMAIN`         | Vite 빌드 환경변수                     |
| `VITE_FIREBASE_PROJECT_ID`          | Vite 빌드 환경변수                     |
| `VITE_FIREBASE_STORAGE_BUCKET`      | Vite 빌드 환경변수                     |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Vite 빌드 환경변수                     |
| `VITE_FIREBASE_APP_ID`              | Vite 빌드 환경변수                     |

앱별 추가 Secret:

| Environment | Secret                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| `firestore` | `GCP_SA_KEY`, `FIREBASE_PROJECT_ID`만 필요                                                              |
| `hub`       | `VITE_CHECKIN_URL`, `VITE_REGISTRATION_URL`, `VITE_FINANCE_URL`, `VITE_APPLY_URL`, `VITE_INVENTORY_URL` |
| `checkin`   | `VITE_KEY_SECRET` (QR 키 네임스페이스. 값이 바뀌면 발급된 QR이 모두 무효가 된다)                        |
| `finance`   | `VITE_KAKAO_JS_KEY`, `APP_URL`, `STORAGE_BUCKET`                                                        |

## 배포 순서 주의

공용 Firestore 규칙(`firebase/checkin-ba4b8/firestore.rules`)은 클라이언트 직접 쓰기를 막고
Cloud Functions를 거치도록 요구하는 컬렉션이 있다. 규칙과 Functions를 함께 바꾼 경우
Functions가 먼저 배포된 뒤 규칙이 적용되어야 하므로, 같은 push에 섞지 말고
Functions 변경을 먼저 배포한 다음 규칙 변경을 push한다.

`VITE_FIREBASE_*` 값은 각 앱의 Firebase 콘솔 > 프로젝트 설정 > 웹 앱에서 확인할 수 있다.

## GCP 서비스 계정 키 발급

1. GCP Console > IAM & Admin > Service Accounts
2. 서비스 계정 생성 (또는 기존 계정 사용)
3. 필요한 역할 부여: `Firebase Hosting Admin`, `Cloud Functions Admin`, `Cloud Datastore Owner` 등
4. Keys > Add Key > JSON 선택 후 다운로드
5. 다운로드된 JSON 내용 전체를 `GCP_SA_KEY` 시크릿 값으로 등록
