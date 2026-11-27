// Shared by the server guards (which redirect) and the home page notice (which reads the param),
// so this file must stay free of server-only imports.

/** Query param the guards add when they send a signed-out visitor home. */
export const SIGN_IN_PARAM = "signin";
export const SIGN_IN_REQUIRED = "required";

/** Where guards send visitors who need to sign in; the home page then asks them to. */
export const SIGN_IN_REDIRECT_PATH = `/?${SIGN_IN_PARAM}=${SIGN_IN_REQUIRED}`;
