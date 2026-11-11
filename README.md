# Conference Monorepo

대회 운영을 위한 모노레포입니다.

## 구조

```
conference/
├── apps/
│   ├── hub/            # 각 앱으로 이동하는 런처
│   ├── registration/   # 참가 등록 웹앱
│   ├── checkin/        # 참가자 체크인 앱
│   ├── apply/          # 지원서/추천서 접수 앱
│   ├── inventory/      # 물품 재고 관리 앱
│   ├── finance/        # 지불/환불 신청서 웹 서비스
│   └── docs/           # 공동 편집 문서 (프로토타입, CI 배포 대상 아님)
├── packages/
│   ├── config/         # 공유 설정 (ESLint, TypeScript, Prettier)
│   ├── firebase/       # 공유 Firebase 초기화/인증 유틸리티
│   └── key-utils/      # 체크인 QR 키 생성
├── firebase/
│   └── checkin-ba4b8/  # hub·registration·checkin·apply·inventory 공용 Firestore 규칙/인덱스
├── turbo.json          # Turborepo 설정
└── pnpm-workspace.yaml # pnpm 워크스페이스
```

hub·registration·checkin·apply·inventory는 Firebase 프로젝트 `checkin-ba4b8` 하나를 공유하고,
finance는 별도 프로젝트를 사용합니다. 공용 Firestore 규칙은 한 파일이므로 수정 시 다섯 앱이 모두 영향을 받습니다.

## 기술 스택

- **패키지 매니저:** pnpm
- **빌드 오케스트레이션:** Turborepo
- **런타임:** Node.js 24
- **프레임워크:** React + Vite + TypeScript
- **백엔드:** Firebase (Hosting, Firestore, Functions, Storage, Auth)

## 시작하기

```bash
# 의존성 설치
pnpm install

# 전체 앱 개발 서버
pnpm dev

# 특정 앱만 실행
pnpm turbo dev --filter=@conference/registration
pnpm turbo dev --filter=@conference/checkin
pnpm turbo dev --filter=@conference/finance

# 전체 빌드
pnpm build

# 특정 앱만 빌드
pnpm turbo build --filter=@conference/finance

# 검증 (CI에서 배포 전에 동일하게 실행)
pnpm typecheck
pnpm lint
pnpm --filter @conference/finance test
```

## 앱별 문서

| 앱           | 문서                                                                          |
| ------------ | ----------------------------------------------------------------------------- |
| Registration | [README](apps/registration/README.md)                                         |
| Checkin      | [README](apps/checkin/README.md), [사용자 가이드](apps/checkin/USER_GUIDE.md) |
| Finance      | [README](apps/finance/README.md), [설정 가이드](apps/finance/SETUP.md)        |

## CI/CD

`main` 브랜치에 push하면 GitHub Actions가 typecheck·lint·테스트를 먼저 실행하고, 통과한 경우에만 변경된 앱을 선별적으로 Firebase에 배포합니다.

- 워크플로우: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
- 시크릿 설정: [`SETUP.md`](SETUP.md)
