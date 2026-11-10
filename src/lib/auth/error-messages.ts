const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập. Vui lòng thử lại.",
  "auth/cancelled-popup-request": "Đã có yêu cầu đăng nhập khác. Vui lòng thử lại.",
  "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép popup và thử lại.",
  "auth/network-request-failed": "Kết nối mạng không ổn định. Vui lòng kiểm tra và thử lại.",
  "auth/user-disabled": "Tài khoản đã bị vô hiệu hóa.",
  "auth/too-many-requests": "Quá nhiều lần thử. Vui lòng đợi một lát rồi thử lại.",
  "auth/unauthorized-domain": "Tên miền này chưa được phép đăng nhập.",
};

const FALLBACK_MESSAGE = "Đăng nhập không thành công. Vui lòng thử lại sau.";

/** Maps a Firebase Auth error to a message for users; unknown errors get a generic message. */
export function getAuthErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
    return AUTH_ERROR_MESSAGES[error.code] ?? FALLBACK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}
