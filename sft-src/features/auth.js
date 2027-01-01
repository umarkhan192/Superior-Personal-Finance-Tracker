// AUTHENTICATION

let v5OtpEmail = "";
let v5AuthBusy = false;
let v5OtpResendAt = 0;

function v5SetFormVisible(id, visible) {
    const element = $(id);

    if (!element) return;

    element.hidden = !visible;
    element.style.display = visible ? "" : "none";
}

function v5SetAuthBusy(busy) {
    v5AuthBusy = busy;

    document.querySelectorAll(
        "#authModal button, #authForm input, #authOtpCode, #resetEmail"
    ).forEach(element => {
        element.disabled = busy;
    });
    $("authModal").setAttribute("aria-busy",String(busy));
    refreshCountdown();
    if(!busy && !$("authOtpForm").hidden) $("authOtpCode").focus();

}

let codeTimer;
function refreshCountdown(){
    clearTimeout(codeTimer);
    if($("authOtpForm").hidden)return;
    const seconds=Math.max(0,Math.ceil((v5OtpResendAt-Date.now())/1000));
    $("authResendOtp").disabled=v5AuthBusy || seconds>0;
    text("authResendOtp",seconds?"Resend in "+seconds+"s":"Resend code");
    if(seconds)codeTimer=setTimeout(refreshCountdown,1000);
}
function authFeedback(error){
    const code=error?.code;
    if(code==="invalid_credentials")return "Email or password incorrect. Try again or reset your password.";
    if(code==="otp_expired")return "That code is invalid or expired. Request another code.";
    if(code==="weak_password")return "Try a longer password with letters, numbers and symbols.";
    if(/rate_limit/.test(code||""))return "Too many attempts. Wait a moment before trying again.";
    if(/fetch|network|offline/i.test(error?.message||""))return "Check your connection and try again.";
    return "Could not complete this request. Check your details and try again.";
}
function checkMatches(){
    const confirm=$("authConfirmPassword");
    const matches=confirm.value===$("authPassword").value;
    text("matchHint",confirm.value?(matches?"Passwords match":"Passwords do not match"):"");
    $("matchHint").dataset.match=String(matches);
}
function v5UpdatePasswordStrength() {
    checkMatches();
    const password = $("authPassword").value;

    let score = 0;

    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    $("authStrengthMeter").value =
        password.length >= 8 ? score : 0;

    text(
        "authStrengthText",
        password.length < 8
            ? "Use at least 8 characters."
            : score >= 3
                ? "Better password length and variety."
                : "Try a longer password with numbers and symbols."
    );
}

function v5SyncSignupUi(mode) {
    const signup = mode === "signup";
    const otp = mode === "otp";

    text(
        "authHeading",
        otp ? "Verify your email"
            : signup ? "Create your account"
            : "Welcome back"
    );

    const subtitle = document.querySelector(
        "#authModal .auth-subtitle"
    );

    if (subtitle) {
        subtitle.textContent = otp
            ? "Follow the link in your email or enter the six-digit code if provided."
            : signup
                ? "Keep your budgets and transactions in one place."
                : "Sign in to see your balances and recent activity.";
    }

    $("authNameRow").hidden = !signup;
    $("authConfirmRow").hidden = !signup;
    $("authPasswordGuide").hidden = !signup;

    $("authFullName").required = signup;
    $("authConfirmPassword").required = signup;
    $("authPassword").minLength = signup ? 8 : 6;

    const forgot = document.querySelector(
        '#authModal [data-action="reset-password"]'
    );

    if (forgot) forgot.hidden = signup || otp;

    const tabs = document.querySelector("#authModal .auth-tabs");

    if (tabs) tabs.hidden = otp;

    $("authPassword").placeholder = signup
        ? "Create a password"
        : "Enter your password";

    if (!signup) {
        $("authFullName").value = "";
    }

    $("authConfirmPassword").value = "";

    for (const [inputId, buttonId] of [
        ["authPassword", "toggleAuthPassword"],
        ["authConfirmPassword", "toggleConfirmPassword"]
    ]) {
        $(inputId).type = "password";
        $(buttonId).textContent = "Show";
        $(buttonId).setAttribute("aria-label","Show "+(inputId==="authPassword"?"password":"confirmation password"));
        $(buttonId).setAttribute("aria-pressed", "false");
    }

    v5UpdatePasswordStrength();
}

function v5TogglePassword(inputId, buttonId) {
    const input = $(inputId);
    const button = $(buttonId);

    const show = input.type === "password";

    input.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
    button.setAttribute("aria-pressed", String(show));
    button.setAttribute(
        "aria-label",
        (show ? "Hide " : "Show ") + (inputId==="authConfirmPassword"||inputId==="repeatPassword"?"confirmation password":"password")
    );
}

on("toggleAuthPassword", "click", () => {
    v5TogglePassword("authPassword", "toggleAuthPassword");
});

on("toggleConfirmPassword", "click", () => {
    v5TogglePassword(
        "authConfirmPassword",
        "toggleConfirmPassword"
    );
});

on("authPassword", "input", v5UpdatePasswordStrength);

on("authConfirmPassword","input",checkMatches);
for(const id of ["newPassword","repeatPassword"])on("toggle"+id,"click",()=>v5TogglePassword(id,"toggle"+id));
on("authOtpCode","paste",event=>{
    const code=event.clipboardData?.getData("text").replace(/[ -]/g,"").trim();
    if(/^[0-9]{6}$/.test(code)){event.preventDefault();$("authOtpCode").value=code;}
});
v5SyncSignupUi("login");

function setAuthMode(mode) {
    authMode = mode;
    clearTimeout(codeTimer);
    $("resetRequest").hidden=true;
    $("resetRequest").reset();
    $("sendReset").textContent="Send reset link";
    $("loginTab").setAttribute("aria-pressed",String(mode==="login"));
    $("signupTab").setAttribute("aria-pressed",String(mode==="signup"));
    $("authModal").querySelector(".auth-card").scrollTop=0;
    clearFieldErrors();

    v5OtpEmail = "";

    v5SetFormVisible("authForm", true);
    v5SetFormVisible("authOtpForm", false);

    $("loginTab")?.classList.toggle(
        "active", mode === "login"
    );

    $("signupTab")?.classList.toggle(
        "active", mode === "signup"
    );

    const button = document.querySelector(
        "#authForm .auth-submit"
    );

    if (button) {
        button.textContent =
            mode === "login" ? "Sign in" : "Create account";
    }

    $("authPassword").value = "";

    $("authPassword").autocomplete =
        mode === "login"
            ? "current-password"
            : "new-password";

    $("authOtpForm").reset();
    v5SyncSignupUi(mode);

    text("authMessage", "");
}

function v5OpenOtp(email, message) {
    v5OtpEmail = email;

    $("authOtpForm").reset();
    $("authOtpEmail").value = email;
    $("authPassword").value = "";

    v5SetFormVisible("authForm", false);
    v5SetFormVisible("authOtpForm", true);
    v5SyncSignupUi("otp");
    refreshCountdown();

    text("authMessage", message);
}

function v5FinishAuth() {
    $("authForm").reset();
    setAuthMode("login");
    closeModal("authModal");
}

on("loginTab", "click", () => {
    if (!v5AuthBusy && authMode!=="login") {setAuthMode("login");$("authEmail").focus();}
});

on("signupTab", "click", () => {
    if (!v5AuthBusy && authMode!=="signup") {setAuthMode("signup");$("authFullName").focus();}
});

$("createAccount").hidden=!db||!!window.SFT_DEMO;
on("createAccount","click",()=>{
    if(!db||currentUser||v5AuthBusy)return;
    setAuthMode("signup");
    showModal("authModal");
});
on("authOpen", "click", async () => {
    if (v5AuthBusy) return;
    if (!db) return notify("Sign-in is unavailable. Use Live Demo for sample data.");

    if (currentUser) {
        if(window.SFT_DEMO && !confirm("Reset this demo? All sample changes will be cleared."))return;
        const { error } = await db.auth.signOut();

        if (error) notify(error.message);
    } else {
        setAuthMode("login");
        showModal("authModal");
    }
});

on("closeAuth", "click", () => {
    if (v5AuthBusy) return;

    v5FinishAuth();
});

on("authForm", "submit", async event => {
    event.preventDefault();

    if (v5AuthBusy) return;

    const email = value("authEmail").trim().toLowerCase();
    const password = $("authPassword").value;
    const mode = authMode;

    const fullName = $("authFullName").value.trim();

    clearFieldErrors();
    text("authMessage","");
    if(mode==="signup" && fullName.length<2)return fieldError("authFullName","Enter at least two characters.");
    if(!$("authEmail").validity.valid)return fieldError("authEmail","Enter a valid email address.");
    if(!password)return fieldError("authPassword","Enter your password.");
    if(mode==="signup" && password.length<8)return fieldError("authPassword","Use at least 8 characters.");
    if(mode==="signup" && $("authConfirmPassword").value!==password){text("matchHint","");return fieldError("authConfirmPassword","Enter the same password again.");}

    v5SetAuthBusy(true);
    text("authMessage", mode==="login"?"Signing in…":"Creating account…");

    try {
        const result = mode === "login"
            ? await db.auth.signInWithPassword({
                email,
                password
            })
            : await db.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        full_name: fullName
                    }
                }
            });

        if (result.error) {
            if (
                mode === "login" &&
                result.error.code === "email_not_confirmed"
            ) {
                v5OtpResendAt = 0;

                v5OpenOtp(
                    email,
                    "Verify your email or request a new OTP."
                );

                return;
            }

            throw result.error;
        }

        if (result.data.session) {
            v5FinishAuth();
            return;
        }

        if (mode === "signup") {
            v5OtpResendAt = Date.now() + 60000;

            v5OpenOtp(
                email,
                "Check your inbox and spam folder."
            );

            return;
        }

        text("authMessage", "Unable to complete login.");

    } catch (error) {
        text("authMessage", authFeedback(error));
    } finally {
        v5SetAuthBusy(false);
    }
});

on("authOtpForm", "submit", async event => {
    event.preventDefault();

    if (v5AuthBusy || !v5OtpEmail) return;

    const token = $("authOtpCode").value.trim();

    if (!/^[0-9]{6}$/.test(token)) {
        text("authMessage", "Enter a valid 6-digit OTP.");
        return;
    }

    v5SetAuthBusy(true);
    text("authMessage", "Verifying email...");

    try {
        const { data, error } = await db.auth.verifyOtp({
            email: v5OtpEmail,
            token,
            type: "email"
        });

        if (error) throw error;

        if (!data.session) {
            setAuthMode("login");
            text("authMessage","Email verified. Please sign in.");
            return;
        }

        v5FinishAuth();
        notify("Email verified successfully!");

    } catch (error) {
        text("authMessage", authFeedback(error));
    } finally {
        v5SetAuthBusy(false);
    }
});

on("authResendOtp", "click", async () => {
    if (v5AuthBusy || !v5OtpEmail) return;

    const remaining = Math.ceil(
        (v5OtpResendAt - Date.now()) / 1000
    );

    if (remaining > 0) {
        text(
            "authMessage",
            `Please wait ${remaining} seconds.`
        );
        return;
    }

    v5SetAuthBusy(true);
    text("authMessage", "Requesting a new OTP...");

    try {
        const { error } = await db.auth.resend({
            type: "signup",
            email: v5OtpEmail
        });

        if (error) throw error;

        v5OtpResendAt = Date.now() + 60000;
        $("authOtpCode").value = "";

        text(
            "authMessage",
            "OTP requested. Please check your email."
        );

    } catch (error) {
        text("authMessage", authFeedback(error));
    } finally {
        v5SetAuthBusy(false);
    }
});

on("authBackLogin", "click", () => {
    if (!v5AuthBusy){setAuthMode("login");$("authEmail").focus();}
});

// Keep feedback next to its field, including when the mobile keyboard is open.
function clearFieldErrors(){
    for(const field of document.querySelectorAll("#authModal [aria-invalid]")){
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-errormessage");
    }
    document.querySelectorAll("#authModal .access-error").forEach(el=>el.remove());
}
function fieldError(id,message){
    clearFieldErrors();
    const field=$(id),hint=document.createElement("small");
    hint.id=id+"Error";
    hint.className="access-error";
    hint.setAttribute("role","alert");
    hint.textContent=message;
    (field.closest(".auth-password-wrap")||field).after(hint);
    field.setAttribute("aria-invalid","true");
    field.setAttribute("aria-errormessage",hint.id);
    field.focus();
    field.scrollIntoView({block:"nearest"});
}
on("authModal","input",event=>{
    if(event.target.hasAttribute("aria-invalid"))clearFieldErrors();
    text("authMessage","");
});
new MutationObserver(()=>{
    if(!$("authModal").hidden && $("authMessage").textContent)
        $("authMessage").scrollIntoView({block:"nearest"});
}).observe($("authMessage"),{childList:true});
function requestPasswordReset(){
    if(!db||v5AuthBusy)return;
    if(currentUser?.email)return sendRecovery(currentUser.email,true);
    const email=value("authEmail");
    setAuthMode("login");
    v5SetFormVisible("authForm",false);
    $("resetRequest").hidden=false;
    document.querySelector("#authModal .auth-tabs").hidden=true;
    document.querySelector('#authModal [data-action="reset-password"]').hidden=true;
    text("authHeading","Reset password");
    document.querySelector("#authModal .auth-subtitle").textContent="Enter your account email to request a reset link.";
    $("resetEmail").value=email;
    $("resetEmail").focus();
}
on("backFromReset","click",()=>{
    const email=value("resetEmail");
    setAuthMode("login");
    $("authEmail").value=email;
    $("authEmail").focus();
});
on("resetRequest","submit",event=>{
    event.preventDefault();
    if(v5AuthBusy)return;
    if(!$("resetEmail").validity.valid)return fieldError("resetEmail","Enter a valid email address.");
    return sendRecovery(value("resetEmail"),false);
});
async function sendRecovery(email,settings){
    const version=sessionVersion;
    const report=msg=>settings?notify(msg):text("authMessage",msg);
    v5SetAuthBusy(true);
    report("Sending reset link…");
    try{
        const {error}=await db.auth.resetPasswordForEmail(email.trim(),{redirectTo:location.origin+location.pathname});
        if(error)throw error;
        if(version!==sessionVersion)return;
        report("If the account exists, check your email for a recovery link.");
        if(!settings)text("sendReset","Send another link");
    }catch(error){
        if(version===sessionVersion)report(authFeedback(error));
    }finally{v5SetAuthBusy(false)}
}

for(const field of document.querySelectorAll(".auth-password-wrap input")){
    const hint=document.createElement("small");
    hint.className="capsHint";
    hint.setAttribute("role","status");
    hint.hidden=true;
    field.parentElement.after(hint);
    const checkCaps=e=>{
        const active=e.getModifierState?.("CapsLock");
        hint.hidden=!active;
        hint.textContent=active?"Caps Lock is on.":"";
    };
    field.addEventListener("keyup",checkCaps);
    field.addEventListener("keydown",checkCaps);
    field.addEventListener("blur",()=>{hint.hidden=true;});
}
