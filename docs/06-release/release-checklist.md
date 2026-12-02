# CutList & Offcut 첫 출시 확인 사항

- [ ] 정적 검사와 초기화를 검증한다.
- [ ] 실제 RN 개발 화면에서 단위 전환·재단·자투리 재사용·완료와 재시작을 확인한다.
- [ ] [승인된 테스트 계획](../design/cutlist-offcut-v1/test-plan.json)에 따라 L3 실행, 독립 화면 검수 3회와 Android 플랫폼 필수 항목의 근거를 남긴다.
- [ ] 후보와 Play 계정, 업로드용 서명, 앱 정책 및 실제 스크린샷을 확인한다.
- [ ] Play Console에서 Data Safety와 콘텐츠 등급을 확인한 뒤 `pnpm run check:release`를 통과시킨다.
- [ ] 버전 원장과 태그, 내부 테스트 트랙 및 production 상태를 각각 기록한다.
- [ ] 공개 스토어와 설치 버전 확인 후 초기 지표와 90일 판정일을 기록한다.
