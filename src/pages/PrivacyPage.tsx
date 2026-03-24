// ============================================================
// LYRA — 개인정보처리방침 페이지
// ============================================================

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-5 py-4 flex items-center gap-3">
          <a
            href="/"
            className="text-gray-400 hover:text-gray-700 text-sm flex items-center gap-1 transition-colors"
          >
            ← 홈으로
          </a>
          <span className="text-gray-200">|</span>
          <span className="text-sm font-semibold text-gray-700">개인정보처리방침</span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-5 py-10 space-y-10">
        {/* 타이틀 */}
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-gray-900">개인정보처리방침</h1>
          <p className="text-sm text-gray-400">시행일: 2026년 3월 25일 &nbsp;|&nbsp; 최종 수정: 2026년 3월 25일</p>
        </div>

        {/* 서문 */}
        <Section>
          <p className="text-sm text-gray-600 leading-relaxed">
            LYRA(이하 "서비스")는 이용자의 개인정보를 중요하게 생각합니다.
            본 개인정보처리방침은 LYRA가 어떤 정보를 수집하고, 어떻게 이용하며, 어떻게 보호하는지를
            투명하게 안내합니다. 서비스를 이용함으로써 본 방침에 동의하는 것으로 간주됩니다.
          </p>
        </Section>

        {/* 1. 운영자 정보 */}
        <Section title="1. 운영자 정보">
          <Table
            rows={[
              ["서비스명", "LYRA (AI 이미지 컨설턴트)"],
              ["서비스 URL", "https://lyra-491003.web.app"],
              ["운영 형태", "개인 운영 서비스"],
              ["문의 이메일", "yhs372610@gmail.com"],
            ]}
          />
        </Section>

        {/* 2. 수집하는 개인정보 */}
        <Section title="2. 수집하는 개인정보 항목">
          <div className="space-y-5">
            <SubSection title="① Google 소셜 로그인 시 자동 수집">
              <Table
                rows={[
                  ["이름(닉네임)", "서비스 내 사용자 식별 표시"],
                  ["이메일 주소", "계정 식별, 관리자 문의 대응"],
                  ["프로필 사진 URL", "헤더 아바타 표시 (URL만 저장, 이미지 파일 미저장)"],
                  ["Google 고유 사용자 ID", "Firebase Auth 계정 연동"],
                ]}
                headers={["항목", "사용 목적"]}
              />
              <Note>Google 계정 비밀번호는 수집·저장하지 않습니다.</Note>
            </SubSection>

            <SubSection title="② 서비스 이용 중 수집">
              <Table
                rows={[
                  ["얼굴·상반신 사진", "AI 퍼스널 컬러·얼굴형 분석 (즉시 처리 후 파기, 서버 미저장)"],
                  ["전신 사진 (선택)", "AI 체형 분석 (즉시 처리 후 파기, 서버 미저장)"],
                  ["분석 결과", "퍼스널 컬러, 얼굴형, 체형, 헤어·패션 추천 텍스트 (Firestore 저장)"],
                  ["AI 생성 이미지", "헤어·코디·아이템 참고 이미지 (Firebase Storage 저장)"],
                  ["일일 사용량", "오늘 분석 횟수 (Firestore 저장, 자정 리셋)"],
                  ["프로필 설정", "나이대, 라이프스타일, 헤어 선호도 등 사용자가 직접 입력 (Firestore 저장)"],
                ]}
                headers={["항목", "처리 방식"]}
              />
            </SubSection>

            <SubSection title="③ 자동 수집 (서비스 운영 목적)">
              <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside">
                <li>Firebase Cloud Functions 오류 로그 (개인 식별 정보 미포함)</li>
                <li>Firebase Hosting 접속 로그 (IP 주소, 접속 시각 — Firebase 자동 수집)</li>
              </ul>
              <Note>접속 로그는 LYRA가 직접 수집·저장하지 않으며, Firebase(Google)가 자체 정책에 따라 관리합니다.</Note>
            </SubSection>
          </div>
        </Section>

        {/* 3. 사진 처리 방침 (핵심) */}
        <Section title="3. 업로드 사진 처리 방침 (중요)">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
            <p className="text-sm font-bold text-amber-800">얼굴·전신 사진은 LYRA 서버에 저장되지 않습니다.</p>
            <ul className="text-sm text-amber-700 space-y-2 list-disc list-inside leading-relaxed">
              <li>
                사용자가 업로드한 사진은 <strong>분석 요청 시점에만</strong> Google Gemini API로 전송됩니다.
              </li>
              <li>
                전송된 사진은 분석 완료 즉시 메모리에서 삭제되며, LYRA의 어떠한 데이터베이스·스토리지에도 저장되지 않습니다.
              </li>
              <li>
                Firebase Storage에 저장되는 이미지는 <strong>AI가 생성한 헤어·코디·아이템 참고 이미지</strong>이며, 사용자의 원본 사진이 아닙니다.
              </li>
            </ul>
          </div>
        </Section>

        {/* 4. 개인정보 처리 위탁 */}
        <Section title="4. 개인정보 처리 위탁 (제3자 제공)">
          <p className="text-sm text-gray-600 mb-4 leading-relaxed">
            LYRA는 서비스 제공을 위해 아래 업체에 개인정보 처리를 위탁합니다.
            위탁받은 업체는 위탁 목적 이외의 용도로 개인정보를 이용하지 않습니다.
          </p>
          <Table
            headers={["수탁사", "위탁 내용", "보유 기간"]}
            rows={[
              ["Google LLC\n(Firebase)", "인증(Firebase Auth), 데이터베이스(Firestore), 파일 저장(Storage), 호스팅", "회원 탈퇴 시 삭제 요청 가능"],
              ["Google LLC\n(Gemini API)", "얼굴·전신 사진 기반 AI 분석 및 이미지 생성", "분석 완료 즉시 파기 (Google API 정책 적용)"],
            ]}
          />
          <Note>
            Google Gemini API의 데이터 처리 정책은{" "}
            <a
              href="https://ai.google.dev/gemini-api/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 underline"
            >
              Google Gemini API 이용약관
            </a>
            을 참고하세요. API를 통해 전송된 데이터는 Google의 서비스 개선 목적으로 활용될 수 있습니다.
          </Note>
        </Section>

        {/* 5. 보유 및 이용 기간 */}
        <Section title="5. 개인정보 보유 및 이용 기간">
          <Table
            headers={["항목", "보유 기간", "파기 사유"]}
            rows={[
              ["Google 계정 정보", "회원 탈퇴 시까지", "Firebase Auth 계정 삭제"],
              ["분석 결과 텍스트", "회원 탈퇴 시까지 (최대 20건 보관)", "삭제 요청 또는 탈퇴 처리 시"],
              ["AI 생성 이미지", "회원 탈퇴 시까지", "Firebase Storage 삭제"],
              ["일일 사용량", "당일 KST 자정 리셋", "자동 만료"],
              ["프로필 설정", "회원 탈퇴 시까지", "삭제 요청 또는 탈퇴 처리 시"],
              ["얼굴·전신 사진", "저장하지 않음 (분석 즉시 파기)", "—"],
            ]}
          />
        </Section>

        {/* 6. 이용자의 권리 */}
        <Section title="6. 이용자의 권리 및 행사 방법">
          <div className="space-y-3 text-sm text-gray-600 leading-relaxed">
            <p>이용자는 언제든지 다음 권리를 행사할 수 있습니다.</p>
            <ul className="list-disc list-inside space-y-2">
              <li><strong>열람 요청:</strong> 본인의 분석 기록·프로필 정보를 서비스 내에서 직접 확인</li>
              <li><strong>수정 요청:</strong> 서비스 내 프로필 설정에서 직접 수정 가능</li>
              <li><strong>삭제 요청:</strong> 분석 기록 삭제 또는 계정 탈퇴 요청 (이메일 문의)</li>
              <li><strong>처리 정지 요청:</strong> 특정 개인정보 처리의 정지를 요청할 권리</li>
            </ul>
            <p className="pt-1">
              계정 탈퇴 및 데이터 삭제 요청은{" "}
              <a href="mailto:yhs372610@gmail.com" className="text-blue-500 underline">
                yhs372610@gmail.com
              </a>
              으로 이메일 문의해 주세요. 요청 접수 후 <strong>7영업일 이내</strong>에 처리합니다.
            </p>
          </div>
        </Section>

        {/* 7. 개인정보 보호 조치 */}
        <Section title="7. 개인정보 보호를 위한 기술적 조치">
          <ul className="text-sm text-gray-600 space-y-2 list-disc list-inside leading-relaxed">
            <li>모든 통신은 <strong>HTTPS(TLS)</strong>로 암호화</li>
            <li>사용자 인증은 Google Firebase Auth를 통한 <strong>OAuth 2.0</strong> 방식</li>
            <li>Gemini API 키는 <strong>Google Secret Manager</strong>에만 보관, 브라우저에 미노출</li>
            <li>Firestore/Storage 보안 규칙으로 <strong>본인 데이터만 접근 가능</strong></li>
            <li>Cloud Functions 인증 미들웨어로 <strong>미인증 요청 전면 차단</strong></li>
            <li>이미지 업로드 크기 제한(10MB) 및 파일 타입 검증</li>
          </ul>
        </Section>

        {/* 8. 쿠키 및 로컬스토리지 */}
        <Section title="8. 쿠키 및 로컬스토리지 사용">
          <Table
            headers={["항목", "저장 위치", "내용", "목적"]}
            rows={[
              ["Firebase 인증 토큰", "IndexedDB (브라우저)", "로그인 세션 토큰", "자동 로그인 유지"],
              ["lyra_onboarded", "로컬스토리지", '"1" 문자열', "온보딩 안내 중복 표시 방지"],
            ]}
          />
          <Note>별도의 광고·추적 쿠키는 사용하지 않습니다.</Note>
        </Section>

        {/* 9. 아동 이용자 */}
        <Section title="9. 만 14세 미만 아동의 이용">
          <p className="text-sm text-gray-600 leading-relaxed">
            LYRA는 만 14세 미만 아동을 대상으로 하지 않습니다.
            만 14세 미만인 경우 보호자의 동의 없이 서비스를 이용하지 않도록 하며,
            해당 사실이 확인될 경우 즉시 관련 정보를 삭제합니다.
          </p>
        </Section>

        {/* 10. 방침 변경 */}
        <Section title="10. 개인정보처리방침 변경 고지">
          <p className="text-sm text-gray-600 leading-relaxed">
            본 방침이 변경될 경우, 변경 사항을 서비스 내 공지 또는 이 페이지를 통해 사전 고지합니다.
            중요한 변경 사항(수집 항목 추가, 제3자 제공 변경 등)은 최소 7일 전에 고지하며,
            변경된 방침은 시행일부터 효력이 발생합니다.
          </p>
        </Section>

        {/* 11. 개인정보 보호책임자 */}
        <Section title="11. 개인정보 보호책임자 및 문의">
          <Table
            rows={[
              ["개인정보 보호책임자", "LYRA 운영자"],
              ["이메일", "yhs372610@gmail.com"],
              ["처리 기간", "문의 접수 후 7영업일 이내"],
            ]}
          />
          <p className="text-sm text-gray-500 mt-3 leading-relaxed">
            개인정보와 관련한 불만이 해결되지 않을 경우{" "}
            <a
              href="https://www.privacy.go.kr"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 underline"
            >
              개인정보보호위원회
            </a>{" "}
            또는{" "}
            <a
              href="https://privacy.kisa.or.kr"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 underline"
            >
              한국인터넷진흥원(KISA)
            </a>
            에 신고하실 수 있습니다.
          </p>
        </Section>

        {/* 푸터 */}
        <div className="border-t border-gray-200 pt-6 text-center">
          <p className="text-xs text-gray-400">
            본 개인정보처리방침은 2026년 3월 25일부터 시행됩니다.
          </p>
          <a href="/" className="text-xs text-blue-400 hover:text-blue-600 mt-2 inline-block transition-colors">
            LYRA 홈으로 돌아가기
          </a>
        </div>
      </div>
    </div>
  );
}

// ── 하위 컴포넌트 ──

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      {title && (
        <h2 className="text-base font-bold text-gray-800 border-l-4 border-rose-400 pl-3">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

function SubSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-gray-700">{title}</h3>
      {children}
    </div>
  );
}

function Table({
  rows,
  headers,
}: {
  rows: string[][];
  headers?: string[];
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-100">
      <table className="w-full text-sm">
        {headers && (
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100">
              {headers.map((h) => (
                <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-gray-50/50"}>
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={`px-4 py-3 text-gray-600 leading-relaxed align-top ${j === 0 ? "font-medium text-gray-700 whitespace-pre-line" : ""}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs text-gray-400 bg-gray-50 rounded-lg px-3 py-2 leading-relaxed mt-2">
      ℹ️ {children}
    </p>
  );
}
