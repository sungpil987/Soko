# 푸시 디포 · Push Depot

옛날 휴대폰의 푸쉬푸쉬에서 영감을 받은 오프라인 소코반 퍼즐입니다. 빨간 모자를 쓴 일꾼을 움직여 파란 구슬을 금색 목표에 놓으세요.

## 플레이

- 방향키를 누르거나 길게 눌러 이동합니다.
- 게임 판을 스와이프하거나 빈칸을 터치해 걸어갈 수 있습니다.
- 구슬은 한 번에 하나만 밀 수 있습니다. 당길 수는 없습니다.
- 되돌리기, 다시하기, 다음 이동 힌트, 스테이지 선택을 지원합니다.
- 4개 구역, 48개 스테이지와 별 기록이 있습니다. 진행 상황은 기기에 자동 저장됩니다.
- 설정에서 효과음, 진동, 이동 애니메이션을 조절할 수 있습니다.

## Android 빌드

JDK 17, Gradle 8.9, Android SDK Platform 35가 필요합니다.

~~~sh
node tools/test-engine.js
gradle :app:assembleRelease
~~~

APK는 `app/build/outputs/apk/release/app-release.apk`에 생성됩니다. GitHub Actions의 **Build Android APK**에서도 빌드하고 Actions 아티팩트로 제공합니다.

APK는 개인 테스트용 공개 키로 서명합니다. 같은 키로 만든 버전은 기존 앱 위에 설치할 수 있습니다. 공개 배포나 Play Store 출시 전에는 반드시 본인만 보관하는 릴리스 서명 키로 교체하세요. 서명 키를 바꾸면 기존 앱을 바로 업데이트할 수 없습니다.

## 구성

- `app/src/main/java` — Android WebView와 기기 저장소
- `app/src/main/assets` — 게임 화면, 픽셀 그래픽, 규칙, 스테이지
- `tools/generate_levels.py` — 결정적 스테이지 생성과 풀이 검증
- `tools/test-engine.js` — 규칙과 48개 스테이지의 최소 밀기 횟수 테스트

별 3개는 최소 밀기 횟수에 2회 이내이고 이동 횟수가 `max(12, 최소 밀기 × 5 + 8)` 이내일 때 받습니다. 별 2개는 최소 밀기 횟수에 6회 이내입니다. 나머지 완료 기록은 별 1개입니다.

원작의 캐릭터나 그래픽을 사용하지 않고 별도로 제작했습니다.
