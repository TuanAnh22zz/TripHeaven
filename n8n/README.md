# AI Tour Builder

AI Tour Builder dùng React, NestJS, Sequelize và PostgreSQL. Trước đây khách đi qua wizard nhiều bước để tạo một job. Workspace hội thoại tại `/ai-tours/new` lưu bản nháp và lịch sử theo tài khoản. Khách có thể chỉnh trực tiếp tóm tắt và xác nhận trước khi NestJS tạo job. n8n điều phối nghiên cứu và lập lịch bằng callback. Lịch trình đã lưu có thể được chuyển thành báo giá do Admin xác minh, sau đó khách chấp nhận để tạo Booking và thanh toán bằng payOS.

## Nâng cấp từ bản đã cài

- Áp dụng các migration 006–009 theo thứ tự trước khi chạy backend mới. 007 bổ sung tiến trình job. 008 thêm hội thoại và tin nhắn. 009 thêm báo giá, đặt mặc định `SYSTEM_TOUR` cho đơn cũ và yêu cầu mỗi Booking chỉ tham chiếu một loại tour. [007](../src/backend/sql/007-ai-tour-progress.sql), [008](../src/backend/sql/008-ai-tour-conversations.sql), [009](../src/backend/sql/009-ai-tour-quotes-booking.sql).
- Xuất bản sao workflow đang dùng và ghi lại credential đã gán. Bản nâng cấp giữ ID `TripHeaven_…` và bổ sung `TripHeaven_Itinerary_Research`. Sau khi import, kiểm tra lại Header Auth ở workflow chính và publish 16 workflow con trước.
- Nên hoàn tất các job đang chạy trước khi thay phiên bản workflow. Backend mới tiếp tục chấp nhận callback đời trước trong job chưa bắt đầu dùng sự kiện phiên bản mới.

## Khởi động

1. Từ `src/backend`, chạy các migration 006–009 trên PostgreSQL của ứng dụng theo cấu hình kết nối hiện có. Migration 009 bổ sung ràng buộc cho bảng `bookings` đã có. Dùng file mẫu để cấu hình tên các biến backend. [Cấu hình backend](../src/backend/.env.example).
2. Sao chép `n8n/.env.example` thành `n8n/.env`. Đặt `N8N_ENCRYPTION_KEY` ngẫu nhiên mạnh và sao lưu kho dữ liệu n8n cùng khóa. Tạo thêm hai secret độc lập cho `N8N_WEBHOOK_SECRET` và `N8N_CALLBACK_SECRET` trong `src/backend/src/.env`. Mỗi secret nên có ít nhất 32 byte ngẫu nhiên.
3. Chạy `docker compose --env-file n8n/.env -f n8n/compose.yml up -d`. Cấu hình pin phiên bản n8n 2.49.6 và bind giao diện quản trị ở localhost. Mở `http://localhost:5678` và thiết lập tài khoản quản trị.
4. Từ thư mục gốc của dự án, sao chép workflow vào container rồi import bằng CLI để giữ các ID đã tham chiếu. Cách này dùng được khi repo nằm ngoài các thư mục Docker Desktop chia sẻ, ví dụ `/Applications/Workspace`.

   ```sh
   docker compose --env-file n8n/.env -f n8n/compose.yml exec -T n8n mkdir -p /tmp/tripheaven-workflows
   docker compose --env-file n8n/.env -f n8n/compose.yml cp n8n/workflows/. n8n:/tmp/tripheaven-workflows/
   docker compose --env-file n8n/.env -f n8n/compose.yml exec -T n8n n8n import:workflow --separate --input=/tmp/tripheaven-workflows
   ```

   Nếu import qua UI và n8n cấp ID khác, gán lại các node Execute Sub-workflow trong `TH_CORE_01_Tour_Orchestrator` và `TH_RES_00_Itinerary_Research` theo tên workflow tương ứng.
5. Trong n8n, tạo credential loại Header Auth, header `X-TripHeaven-Webhook-Secret`, giá trị trùng `N8N_WEBHOOK_SECRET` của backend. Gán credential thật vào node `Authenticated webhook` trong workflow chính. Publish tất cả workflow con trước, sau đó publish workflow chính để dùng URL production `/webhook/tripheaven-ai-tour`. Workflow chỉ nhận yêu cầu từ backend.
6. Workflow con gọi `http://host.docker.internal:3000` theo cấu hình Docker phát triển. Khi chạy chung mạng container hoặc dùng URL backend khác, chỉnh URL ở các node `Invoke TripHeaven` hoặc tái xuất bằng `TRIPHEAVEN_WORKFLOW_CALLBACK_ORIGIN=http://backend:3000 node n8n/build-workflows.mjs` trước khi import. Backend ký callback token ngắn hạn theo ID, lần chạy và thời hạn công việc. Không cần khai báo `N8N_CALLBACK_SECRET` trong n8n.
7. Đặt `N8N_TOUR_WEBHOOK_URL` tới webhook production. Chạy backend từ `src/backend` bằng `npm run dev`, và frontend từ thư mục gốc bằng `npm run dev`. Mở **Tour → Tạo tour với AI**, đăng nhập bằng tài khoản khách và mô tả chuyến đi. Xem lại tóm tắt rồi chọn **Xác nhận tạo tour**. `AI_TOUR_DEMO_MODE=true` cho phép thử đến bước xem lịch trình. Để thử luồng báo giá, dùng tour mới với `AI_TOUR_DEMO_MODE=false` và cấu hình các nguồn cần thiết. Production dùng TLS và giới hạn truy cập endpoint nội bộ cho mạng n8n.

## Kiến trúc và thứ tự thực thi

```mermaid
flowchart LR
  C["Hội thoại + bản nháp PostgreSQL"] -->|Khách xác nhận| G["Gateway<br/>Header Auth + schema + job context"]
  G --> S["Supervisor"]
  S --> D{"Khách cần gợi ý điểm đến?"}
  D -->|Có| DS["Destination Discovery"]
  D -->|Đã chọn| R["Research chuyên trách"]
  DS --> R
  R --> I["TH_RES_00<br/>Nghiên cứu hoạt động"]
  I --> P["Itinerary Architect"]
  P --> Q["Quality Gate<br/>Lịch, nguồn và chi phí"]
  Q -->|Có phương án sửa ngân sách| B["Budget Optimizer<br/>Tối đa 2 vòng"]
  Q -->|Không cần tối ưu| O["Kiểm định cuối + lưu tour"]
  B --> O
  G -->|Yêu cầu sửa tour| V["Tour Revision"]
  V --> Q
  R -. lỗi giao tiếp .-> E["Error Handler"]
  O -. lỗi giao tiếp .-> E
  O --> A["Admin xác minh báo giá"]
  A -->|Khách chấp nhận| K["Booking AI_TOUR"]
  K --> X["payOS và đối soát"]
```

| Nhóm | Workflow hiển thị | ID ổn định |
| --- | --- | --- |
| Gateway | TH_CORE_01_Tour_Orchestrator | TripHeaven_AI_Tour_Main |
| Job / lỗi | TH_CORE_02_Job_Progress / TH_CORE_03_Error_Handler | TripHeaven_Tour_Start / TripHeaven_Tour_Error_Handler |
| Intelligence | TH_AI_01_Travel_Supervisor / TH_AI_02_Destination_Discovery | TripHeaven_Supervisor / TripHeaven_Destination_Discovery |
| Nghiên cứu lịch trình | TH_RES_00_Itinerary_Research | TripHeaven_Itinerary_Research |
| Research | TH_RES_01 đến TH_RES_06 | TripHeaven_Flight_Research, Hotel_Research, Destination_Research, Food_Research, Transport_Research, Activity_Research (cùng tiền tố TripHeaven_) |
| Planning | TH_PLAN_01_Itinerary_Architect / TH_PLAN_02_Budget_Optimizer | TripHeaven_Itinerary_Planner / TripHeaven_Budget_Optimizer |
| QA | TH_QA_01_Quality_Gate | TripHeaven_Quality_Gate |
| Delivery và revision | TH_OUT_01_Result_Delivery / TH_OUT_02_Tour_Revision | TripHeaven_Tour_Validation / TripHeaven_Tour_Revision |

- Main dùng `schemas/workflow-request.schema.json`. Các workflow con nhận cùng contract văn bản tối giản, kiểm đầu vào và đầu ra ở canvas. NestJS thực thi provider và chuẩn hóa kết quả, giữ quy tắc sở hữu, persistence và credential ở backend. Canvas dùng [_specialist-result.schema.json_](schemas/specialist-result.schema.json), bao gồm kết quả, nguồn, thời gian và mã lỗi theo tác vụ.
- Research chạy **tuần tự trong một job** với Execute Sub-workflow chờ hoàn tất. Nhiều job có thể chạy theo giới hạn backend. Flight/Hotel bỏ qua theo điều kiện người dùng. Discovery chạy trước khi cần tra chuyến bay và khách sạn. Thông tin điểm đến suy ra luôn nằm trong danh mục.
- `TH_RES_00_Itinerary_Research` chạy sau khâu tra điểm đến, ăn uống và phương tiện. Workflow gọi chuyên viên hoạt động đã có với cùng stage và sequence để các callback cũ tiếp tục dùng được. Trước khi lưu, NestJS đối chiếu các chặng đường bộ có dữ liệu và cho Architect tối đa một lần sửa giờ nếu có xung đột. Lịch sử job vẫn dùng các stage cũ.
- Callback `POST /internal/ai-tours/jobs/:id/step` dùng [schema sự kiện](schemas/workflow-step.schema.json) và token gắn theo ID/lần chạy/thời hạn. NestJS xác minh stage, sequence và khóa hàng trong giao dịch. Callback lặp, hết hạn hoặc đến sau hủy không ghi kết quả mới. Callback tới trước điều kiện tiên quyết nhận HTTP 409.
- Chuyên viên báo `SUCCESS`, `PARTIAL`, `FAILED`, `SKIPPED` qua contract. Các mã xác thực provider, giới hạn lượt gọi, timeout và gián đoạn được diễn giải ở Studio bằng nội dung của TripHeaven. SerpApi thử lại một lần khi lỗi mạng, HTTP 429 hoặc HTTP 5xx. Công việc terminal có thể thử lại qua backend với giới hạn lần chạy.
- Gate quyết định bằng code. Nó kiểm tính nhất quán của ngày và ngân sách với yêu cầu đã xác thực, tham chiếu nguồn, chồng giờ, giờ đến nếu có, điểm bắt buộc, sức chứa đã khai, giá hết hạn và đơn vị VND. Khi cần tối ưu, chỉ thay phương án dịch vụ cùng nhóm có giá thấp hơn, giữ ngày/khách/lịch hoạt động. Backend revalidate sau mỗi vòng và trước khi lưu. Trường hợp vượt chi hoặc thiếu điểm bắt buộc trả kết quả từng phần kèm cảnh báo nếu lịch trình hợp lệ về cấu trúc.
- Prompt theo vai trò nằm trong [ai-tour-agents.ts](../src/backend/src/modules/ai-tours/ai-tour-agents.ts). Structured log dùng `jobId`, lần chạy và mã thực thi để nối các sự kiện. Job lưu thời lượng mỗi bước, số lần gọi provider, số lần gọi AI ở tầng adapter, retry provider và số vòng tối ưu. Không ghi prompt, thông tin credential hay output thô. Model stream hiện chưa cung cấp số token theo job. Có thể bật `AI_TOUR_ADVISORY_REVIEW=true` để AI góp ý thêm về sở thích và nhịp độ. Nhận xét này dùng mã được kiểm tra, không thay đổi kết luận của Quality Gate.
- n8n 2.49.6 dùng các node core và Execute Sub-workflow với các ID cố định. Editor n8n dùng nội bộ, khách chỉ sử dụng TripHeaven. Xác nhận quyền sử dụng n8n theo mô hình triển khai của đơn vị trước khi vận hành thương mại. [Tài liệu pháp lý n8n](https://n8n.io/legal/)

## Nguồn dữ liệu

- **TripHeaven** cung cấp điểm đến và hoạt động từ lịch trình tour có sẵn. Bản nháp tự túc ghi rõ các mục chưa có nguồn.
- **Gemini** tái sử dụng `GEMINI_API_KEY` và `GEMINI_MODEL` trong backend. Khi AI lập lịch lỗi, hệ thống có thể lưu bản lịch trình tham khảo có nguồn và ghi nhận kết quả từng phần. Tạo lại ngày có thể báo lỗi để bảo toàn lịch hiện tại.
- **SerpApi** dùng `AI_TOUR_SERPAPI_KEY` cho Flights, Hotels và Maps. Với vé khứ hồi, adapter dùng token của tối đa hai chuyến đi để thử truy vấn chặng về. Trang kết quả hiển thị từng chặng có nguồn. Tìm khách sạn theo ngày nhận/trả phòng và sức chứa, phân biệt giá mỗi đêm với tổng kỳ lưu trú. Giá nhóm chuyến bay, giá nhiều phòng và khoản thuế phí chưa rõ cần được xác minh trước khi cộng vào báo giá. Maps ghi địa chỉ, khu vực và giờ mở cửa theo ngày khi nguồn có trả về.
- **Google Routes** dùng `AI_TOUR_GOOGLE_ROUTES_KEY` để kiểm tra tối đa bốn cặp hoạt động liền nhau có tọa độ và phương tiện đường bộ phù hợp trong mỗi lượt. Kết quả ghi thời gian, khoảng cách và chặng cần chỉnh. Lịch tàu/phà/cano, giá xe thuê, lịch về và thời gian tới sân bay còn phụ thuộc nguồn theo từng hành trình.
- Để thử nguồn thật, điền khóa vào `src/backend/src/.env`, đặt `AI_TOUR_DEMO_MODE=false`, khởi động lại backend rồi tạo yêu cầu mới. `GET /ai-tours/configuration` cho biết backend đang dùng demo hay dữ liệu thật và nguồn nào đã khai báo khóa.
- Nhà cung cấp hết hạn, thiếu quyền hoặc bị giới hạn trả về trạng thái tương ứng. Không tự chuyển sang fixture. Cấu hình phát hành cần xác nhận vùng phủ, tài khoản, chi phí, chính sách lưu trữ dữ liệu nhà cung cấp và điều khoản áp dụng cho n8n ở mô hình của TripHeaven. Chỉ quản trị viên vận hành truy cập n8n. Khách dùng giao diện TripHeaven và không cấp credential cho n8n.

Tài liệu nhà cung cấp [n8n và điều khoản sử dụng](https://n8n.io/legal/), [SerpApi Google Flights](https://serpapi.com/google-flights-api), [SerpApi Google Hotels](https://serpapi.com/google-hotels-api), [SerpApi Google Maps](https://serpapi.com/google-maps-api) và [Google Routes](https://developers.google.com/maps/documentation/routes).

### Tra cứu Google Search

Bật `AI_TOUR_GROUNDING_ENABLED=true` và cấu hình `GEMINI_API_KEY` cùng một model hỗ trợ Google Search qua `AI_TOUR_GROUNDING_MODEL`. Nếu để trống model riêng, adapter dùng `GEMINI_MODEL`. Backend gọi Gemini Interactions API với `store:false`. Khách chủ tour chủ động gửi câu hỏi trên trang kết quả và xem câu trả lời kèm nguồn, gợi ý tìm kiếm. Kết quả chỉ dùng trong lần hiển thị này. Dữ liệu đưa vào lịch trình, ngân sách và báo giá đến từ adapter provider hoặc bằng chứng do Admin xác minh. [Hướng dẫn Grounding](https://ai.google.dev/gemini-api/docs/google-search), [điều khoản Google Search Grounding](https://ai.google.dev/gemini-api/terms#grounding-with-google-search).

## Điểm vào

- Trang: `/ai-tours`, `/ai-tours/new`, `/ai-tours/jobs/:jobId`, `/ai-tours/:tourId`, `/my-ai-tours`.
- API công khai: `GET /ai-tours/configuration`.
- API đăng nhập: `POST /ai-tours/generate`, `GET /ai-tours/jobs/:id`, `POST /ai-tours/jobs/:id/retry`, `POST /ai-tours/jobs/:id/cancel`, `GET /ai-tours`, `GET|PATCH|DELETE /ai-tours/:id`, `POST /ai-tours/:id/regenerate`. Gửi UUID v4 khác nhau cho mỗi thao tác mới qua header `Idempotency-Key` khi tạo hoặc tạo lại ngày. PATCH và tái tạo cần `version` hiện tại. Gửi `day` và `instruction` để sửa riêng một ngày hoặc `service` với `flight`, `hotel`, `transport`, `optimizer` để làm mới một nhóm.
- Có [mẫu sự kiện](examples/progress-event.json) và [mẫu kết quả có giá minh họa](examples/specialist-result-demo.json). Thời gian trong mẫu cần thay theo lần chạy thực tế. `examples/generate-da-nang.json` minh họa yêu cầu 6 khách. Đổi `destinationIds` theo `GET /destinations/all` và chọn ngày phù hợp. GET job hoàn tất sẽ trả `tourId`. PATCH `{"version":1,"saved":true}` lưu tour ở tài khoản. `examples/itinerary-unpriced.json` minh họa draft khi chưa có giá.

### Hội thoại, báo giá và thanh toán

| Điểm vào | Yêu cầu và kết quả |
| --- | --- |
| `GET /ai-tours/conversations`, `POST /ai-tours/conversations` | Lấy hội thoại đang mở gần nhất hoặc tạo với `{draft}`. |
| `GET\|DELETE /ai-tours/conversations/:id` | Chủ hội thoại mở lại hoặc xóa bản nháp và tin nhắn. |
| `POST /ai-tours/conversations/:id/messages/:requestId` | Gửi `{version,message}`. Dùng cùng UUID cho lần gửi lại của cùng tin nhắn. |
| `PATCH /ai-tours/conversations/:id/draft` | Gửi `{version,draft}`. Dùng `null` để xóa trường. |
| `POST /ai-tours/conversations/:id/confirm` | Gửi `{version,confirmed:true}`. Trả `jobId` sau khi xác thực bản tóm tắt. |
| `POST /ai-tours/research/:tourId` | Chủ tour gửi `{question,consent:true}` để tra cứu Google. |
| `GET\|POST /ai-tours/quotes/tour/:tourId` | Xem báo giá hoặc yêu cầu theo `{version}` của lịch trình. |
| `GET /admin/ai-tour-quotes`, `GET /admin/ai-tour-quotes/:quoteId` | Admin xem hàng chờ, yêu cầu, lịch trình, nguồn và trạng thái Booking. |
| `POST /admin/ai-tour-quotes/:quoteId/review` | Admin gửi `{version,action,note}`. Khi duyệt, gửi thêm `verified:true`, `expiresAt` ISO và `lines` gồm `category,label,amount,evidence` với `serviceRef` nếu đã chọn ứng viên. |
| `POST /ai-tours/quotes/:quoteId/booking` | Chủ báo giá gửi `{accepted:true,version,tourVersion,name,email,phone}`. Trả `bookingId` duy nhất cho báo giá. |
| `POST /booking/:bookingId/payos-payment` | Tạo hoặc lấy lại link payOS cho Booking. Số tiền lấy từ báo giá đã duyệt. |
| `POST /payments/payos/webhook` | Xác minh chữ ký và số tiền trước khi cập nhật giao dịch. |

Trong Admin, mở **Báo giá tour AI**, kiểm tra từng khoản từ nhà cung cấp và ghi căn cứ. Hạn báo giá tối đa 7 ngày và nằm trong phạm vi ngày khởi hành. Phí dịch vụ chỉ được duyệt khi đã cấu hình `AI_TOUR_SERVICE_FEE_VND`. Khi khách chấp nhận báo giá, Booking xuất hiện trong lịch sử và trang quản trị hiện có. Thanh toán thành công được ghi nhận qua webhook. Nhân viên vẫn cần xác nhận từng dịch vụ với nhà cung cấp. [API payOS](https://payos.vn/docs/api/), [chữ ký webhook](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/).

## Điểm tích hợp trong mã nguồn

| Hạng mục | Tệp thêm và điểm tích hợp |
| --- | --- |
| Hội thoại | `AiTourConversation.tsx`, `ai-tour-conversation.{controller,service,contract}.ts`, `ai-tour-conversation-agent.ts`, `ai-tour-conversation.model.ts`. Route hiện có trong `App.tsx` chuyển từ wizard sang workspace. |
| Nghiên cứu và lịch trình | `ai-tour-grounding.{controller,service}.ts`, `AiTourGrounding.tsx`, `ai-tour-route.service.ts`. Các adapter trong `ai-tour-research.service.ts`, Architect trong `ai-tour-agents.ts` và kiểm định trong `ai-tour-plan.ts` dùng trường nguồn bổ sung. |
| Báo giá và đặt tour | `ai-tour-quotes.{controller,service}.ts`, `ai-tour-quote.model.ts`, `AiTourQuote.tsx` và trang Admin `AiTourQuotes.tsx`. Booking, payOS, lịch sử và báo cáo Admin đọc loại đơn và báo giá liên kết. |
| Workflow | `build-workflows.mjs` sinh 17 bản JSON. `schemas/` và `examples/` mô tả các trường dùng giữa n8n và NestJS. |

Lịch biểu diễn, hành lý, điều kiện tham gia, lịch tàu/phà và báo giá nhiều phòng phụ thuộc nguồn theo từng lựa chọn. Admin đối chiếu các mục đó khi duyệt. TripHeaven chưa có tích hợp giữ chỗ và đặt dịch vụ tự động.

## Xử lý lỗi khi triển khai

| Dấu hiệu | Kiểm tra |
| --- | --- |
| `GET /ai-tours/configuration` báo `configured: false` | Cấu hình URL, hai khóa khác nhau và khởi động lại backend. |
| n8n trả webhook 404 | Publish workflow chính sau các workflow con, dùng `/webhook/tripheaven-ai-tour`. |
| n8n trả 401/403 trước khi nhận job | Kiểm tra Header Auth, tên header và credential gán trong node Authenticated webhook. |
| Job nhận rồi dừng | Kiểm tra URL ở các node Invoke TripHeaven, migration 007 và khả năng gọi NestJS từ container. |
| Job báo kết quả từng phần | Xem các chuyên viên có trạng thái thiếu dữ liệu. Kiểm tra khóa, giới hạn provider và dữ kiện cần thiết của hành trình. |

## Kiểm thử

- Backend `npm test -- --runInBand` và `npm run build`.
- Từ `src/backend`, chạy `node test/ai-tour-integration.cjs` sau khi build. Kiểm thử dùng PostgreSQL cô lập với pgvector và mô phỏng Gemini, nguồn du lịch, n8n callback và payOS. Kiểm thử gồm quyền sở hữu, hội thoại tải lại, xác nhận lặp, báo giá sai phiên bản/hết hạn/thiếu giá, Booking và webhook lặp/sai số tiền. Dùng `AI_TOUR_TEST_PG_BIN` nếu PostgreSQL không nằm ở đường dẫn Homebrew mặc định.
- Frontend `npm run build`.
- Kiểm tra workflow JSON và nhánh bỏ qua bằng `node --test n8n/workflows.test.mjs`.
- Đặt `AI_TOUR_TEST_CHROME` tới binary Chrome khi chạy kiểm thử HTTP để kiểm tra thêm luồng trình duyệt ở 1440 px, 820 px và 390 px. Đặt `AI_TOUR_TEST_SCREENSHOTS_DIR` nếu cần lưu ảnh kiểm thử.
- Để kiểm thử import, publish và gọi webhook bằng n8n 2.49.6 thật, dùng Node 24 trong `PATH` rồi chạy `AI_TOUR_TEST_N8N_CLI=/duong-dan/n8n/bin/n8n node n8n/runtime-smoke.cjs`. Script dùng n8n cô lập và callback mô phỏng.
