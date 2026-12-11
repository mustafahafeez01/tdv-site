'use strict';

for (const countdown of document.querySelectorAll('.passport-countdown')) {
  const control = countdown.querySelector('.passport-countdown__control');
  countdown.dataset.motion = 'on';
  control.addEventListener('click', () => {
    countdown.dataset.motion = countdown.dataset.motion === 'on' ? 'off' : 'on';
  });
}
