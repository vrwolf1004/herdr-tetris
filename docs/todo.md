# 할 일

갱신: 2026-12-11. 상태 표기: `[ ]` 할 일, `[x]` 완료, `[-]` 하지 않기로 정함.

## 개선 제안 (2026-10-23)

- [-] **스네이크 최고 점수를 파일에 저장하지 않음 (결정: 의도)**
  - 최고 점수는 실행하는 동안만 기억한다. 프로세스가 끝나면 사라진다 (`src/extend/snake.py` 의 `self.best`).
  - 근거: `docs/usage.ko.md` 에 "스네이크의 최고 점수는 실행하는 동안만 기억하며 저장하지 않습니다"라고 적혀 있다.
  - 저장하려면 상태 폴더에 JSON 으로 쓰고 시작할 때 읽는다. 지금은 하지 않는다.

- [x] **게임 중 숫자 키 1~4 는 판을 버리지 않음 (정정: 2026-12-11)**
  - 앞서 "진행 중인 판이 사라진다"고 적었던 것은 틀렸다. `main`(`src/extend/tetris.py`)이 판 객체를 그대로 두고, 끝난 판만 숫자 키로 들어갈 때 새로 시작한다.
  - 근거 테스트: `tests/test_number_keys_switch.py` (`test_digit_during_a_running_tetris_game_switches_and_the_board_stays` 외 스네이크·지뢰찾기 테스트).
  - 근거 문서: `docs/usage.ko.md` 81행 "두고 온 판은 그대로 남아 있어 돌아가면 이어서 합니다".
  - 미확인: `docs/usage.md`(영문)에 같은 내용이 있는지는 보지 않았다.

- [x] **호스트가 비정상 종료하면 `running` 표식이 남아 다시 시작하지 않음**
  - 표식에 호스트 프로세스 id 를 적고, 그 프로세스가 살아 있을 때만 "이미 실행 중"으로 본다 (`src/extend/plugin.py:129-160`, `:191`).
  - 근거 테스트: `tests/test_running_marker.py` 의 `test_marker_of_a_dead_host_starts_again_in_the_normal_path`, `test_marker_of_a_live_host_does_nothing`, `test_host_writes_its_own_pid_as_the_marker`.
  - 미확인: 실제 herdr 에서 호스트 프로세스를 강제로 끊은 뒤 `herdr plugin action invoke` 로 `start` 가 게임을 다시 띄우는지 확인해야 한다.

## 결정 기록 (2026-12-11)

- [-] **숫자 키 확인 문구 (결정: 넣지 않음, 2026-12-11)**: 판이 버려지지 않으므로 확인 문구는 넣지 않는다. 판이 실제로 사라지는 동작이 생기면 그때 다시 정한다.
