  Task 20: 수동 스모크 테스트 — 사용자 진행 필요

  이 단계는 실제 llama-server.exe + GGUF 모델로 직접 돌려봐야 합니다.

  사전 준비 체크

  - llama-server.exe 로컬에 있음 (예: C:\tools\llama.cpp\llama-server.exe)
  - 최소 1개 .gguf 모델 파일 (예: D:\models\<model>.gguf)
  - (선택) nvidia-smi가 PATH에 — 없으면 GPU 패널이 N/A로 표시됨 (정상 동작)

  실행 절차

  1. npm run dev — Electron 윈도우가 뜸. 첫 실행이라 Settings 모달이 강제로 열림
  2. Settings 입력 — Browse로 llama-server.exe와 모델 폴더 선택, Save
  3. 모델 선택 + ▶ Start — 사이드바에서 모델 클릭, Start. 상태 표시등이 amber(starting) → green(running)
  4. 프롬프트 송신 — "Say hi in one sentence." → Send. 응답이 토큰별 스트리밍, t/s 실시간 갱신
  5. 중간 정지 — 긴 프롬프트 보낸 뒤 [Stop]. (stopped by user) 마커 확인
  6. 모델 교체 — Stop → 다른 모델 선택 → Start. (Task Manager에서 llama-server.exe가 1개만 실행 중인지 확인)
  7. 앱 재시작 + 영속화 확인 — 종료 후 npm run dev 재실행. Settings 모달이 다시 뜨지 않고 사이드바가 즉시 채워지면 OK
  8. 에러 케이스 1: 잘못된 경로 — Settings에서 존재하지 않는 .exe로 변경. Start 시도. 에러 배너 + "View log" 작동 확인
  9. 에러 케이스 2: 포트 충돌 — python -m http.server 8080 다른 터미널에서 띄우고 Start. "Port 8080 is in use"
  다이얼로그 확인. 그 후 python 프로세스 종료

  결과 알려 주세요

  - 전부 통과 → "스모크 OK"
  - 일부 실패 → 어느 단계에서 어떻게 실패했는지 (저는 그걸 받아서 수정)
  - 일단 건너뛰고 마무리만 하고 싶으면 → "스모크 스킵"

  ---

    다음에 손볼 만한 것 (스펙 § 10 기준)

  - 파라미터 프리셋 (named 설정 저장)
  - 멀티턴 채팅 히스토리
  - 응답 export (markdown/json)
  - 모델 비교 모드 (다중 인스턴스)
  - macOS 지원
