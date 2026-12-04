(function () {
  var GAS_URL = 'https://script.google.com/macros/s/AKfycby3vP2b3iLnQC9dw0PsCl4ogeufwDBCU2eqEJaODNToNFjHc0kRUHZGo6sDVAOXGPHd/exec';
  var isSent = false;
  var capturedEmail = '';

  // 이메일 형식 판별
  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  // 1) 고객이 하단 Salesforce 폼에 이메일을 입력할 때 실시간으로 값 캡처
  function captureEmailFromEvent(e) {
    var path = e.composedPath ? e.composedPath() : [e.target];
    var el = path[0];
    if (!el || el.tagName !== 'INPUT') return;

    var val = (el.value || '').trim();
    var meta = (
      (el.type || '') + ' ' +
      (el.name || '') + ' ' +
      (el.id || '') + ' ' +
      (el.getAttribute('aria-label') || '')
    ).toLowerCase();

    if (meta.indexOf('email') !== -1 || meta.indexOf('이메일') !== -1 || isValidEmail(val)) {
      if (isValidEmail(val)) {
        capturedEmail = val;
      }
    }
  }

  document.addEventListener('input', captureEmailFromEvent, true);
  document.addEventListener('change', captureEmailFromEvent, true);

  // 2) 제출 시점 백업: 중첩된 Shadow DOM 내부까지 모두 탐색해 이메일 찾기
  function findEmailDeep(root) {
    if (!root) return '';
    var inputs = root.querySelectorAll ? root.querySelectorAll('input') : [];
    for (var i = 0; i < inputs.length; i++) {
      var val = (inputs[i].value || '').trim();
      if (isValidEmail(val)) return val;
    }
    var all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) {
        var found = findEmailDeep(all[j].shadowRoot);
        if (found) return found;
      }
    }
    return '';
  }

  function getCheckedValues(name, otherInputName) {
    var checked = Array.prototype.slice.call(
      document.querySelectorAll('#tsSurveyForm input[name="' + name + '"]:checked')
    );
    return checked
      .map(function (el) {
        if (el.value === '기타' && otherInputName) {
          var otherEl = document.querySelector('#tsSurveyForm input[name="' + otherInputName + '"]');
          var otherText = otherEl ? otherEl.value.trim() : '';
          return otherText ? '기타(' + otherText + ')' : '기타';
        }
        return el.value;
      })
      .join(', ');
  }

  function getRadioValue(name, otherInputName) {
    var selected = document.querySelector('#tsSurveyForm input[name="' + name + '"]:checked');
    if (!selected) return '';
    if (selected.value === '기타' && otherInputName) {
      var otherEl = document.querySelector('#tsSurveyForm input[name="' + otherInputName + '"]');
      var otherText = otherEl ? otherEl.value.trim() : '';
      return otherText ? '기타(' + otherText + ')' : '기타';
    }
    return selected.value;
  }

  function sendSurveyToSheet() {
    if (isSent || !GAS_URL) return;

    var sfOffer = document.querySelector('sf-offer');
    var email = capturedEmail || (sfOffer ? findEmailDeep(sfOffer.shadowRoot || sfOffer) : '');

    var payload = {
      email: email,
      q1: getCheckedValues('q1_data_domain[]', 'q1_data_domain_other'),
      q2: getCheckedValues('q2_pain_points[]', 'q2_pain_points_other'),
      q3: getRadioValue('q3_token_mgmt', 'q3_token_mgmt_other'),
      q4: getRadioValue('q4_live_demo', null)
    };

    if (!payload.q1 && !payload.q2 && !payload.q3 && !payload.q4) return;

    isSent = true;

    fetch(GAS_URL, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).catch(function () {
      isSent = false;
    });
  }

  // '기타' 텍스트 입력 시 해당 항목 자동 체크
  document.addEventListener('input', function (e) {
    if (e.target && e.target.classList.contains('ts-survey-other-input')) {
      var option = e.target.closest('.ts-survey-option--other');
      var control = option ? option.querySelector('input[type="checkbox"], input[type="radio"]') : null;
      if (control && e.target.value.trim() !== '') {
        control.checked = true;
      }
    }
  });

  // 하단 '설문 제출하기' 버튼 클릭 감지
  document.addEventListener(
    'click',
    function (e) {
      var path = e.composedPath ? e.composedPath() : [e.target];
      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (!node || !node.tagName) continue;
        var tag = node.tagName.toLowerCase();
        var text = (node.textContent || '').trim();
        var type = node.getAttribute ? node.getAttribute('type') : '';

        if ((tag === 'button' || tag === 'input') && (type === 'submit' || text.indexOf('설문 제출하기') !== -1)) {
          sendSurveyToSheet();
          break;
        }
      }
    },
    true
  );
})();