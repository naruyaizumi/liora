#!/usr/bin/env bash

PAIRING_NUM=""
PAIRING_CODE=""
OWNERS_ARRAY="[]"
WATERMARK=""
AUTHOR=""
STICKPACK=""
STICKAUTH=""
THUMBNAIL_URL=""
SELF_MODE="false"
LOG_LEVEL="info"
BAILEYS_LOG="silent"
LOG_PRETTY="true"
LOG_COLORIZE="true"
LOG_TIME="HH:MM"
LOG_IGNORE="pid,hostname"
ENV_REUSED=0

validate_phone() { [[ "$1" =~ ^[0-9]{10,15}$ ]]; }
validate_pairing_code() { [[ "$1" =~ ^[A-Za-z0-9]{8}$ ]]; }
validate_time_format() { [[ "$1" =~ ^[HMSmsDdYy:/.[:space:]-]+$ ]]; }
validate_timezone() { [[ "$1" =~ ^[A-Za-z0-9_+/-]+$ ]]; }

prompt_reuse_env() {
    ENV_REUSED=0
    if [ -z "$PREV_BACKUP" ] || [ ! -s "$PREV_BACKUP/.env" ]; then return 0; fi
    if confirm "Reuse the configuration (.env) from the previous installation?" Y LIORA_REUSE_ENV; then
        cp "$PREV_BACKUP/.env" "$WORK_DIR/.env"
        chmod 600 "$WORK_DIR/.env"
        ENV_REUSED=1
        log "Previous configuration restored."
    fi
}

prompt_pairing() {
    header "WhatsApp Configuration" "Link the bot with your WhatsApp account."
    ask_value PAIRING_NUM "WhatsApp number (without +)" "" validate_phone LIORA_PAIRING_NUMBER "Invalid format. Enter 10-15 digits without + or spaces."
    log "Phone number: ${GREEN}+${PAIRING_NUM}${RESET}"
    ask_value PAIRING_CODE "Pairing code (8 letters/digits)" "CUMICUMI" validate_pairing_code LIORA_PAIRING_CODE "The pairing code must be exactly 8 letters or digits."
    log "Pairing code configured."
    echo ""
}

prompt_owners() {
    header "Owner Configuration" "Owners have full administrative access. You can also configure them later in .env."
    OWNERS_ARRAY="[]"
    local -a owners=()
    local num existing dup add=0 item

    if [ -n "${LIORA_OWNERS:-}" ]; then
        local IFS=','
        for item in $LIORA_OWNERS; do
            item="${item// /}"
            if ! validate_phone "$item"; then die "Invalid owner number in LIORA_OWNERS: ${item}"; fi
            owners+=("$item")
        done
        unset IFS
    else
        ask_yes_no add "Add owner numbers?" N
        if [ "$add" = 1 ] && can_prompt; then
            say "${DIM}Enter numbers one by one. Leave empty to finish.${RESET}"
            while :; do
                tty_read num "${WHITE}Owner number${RESET} ${DIM}[empty = done]${RESET}: "
                if [ -z "$num" ]; then break; fi
                if ! validate_phone "$num"; then
                    error "Invalid format. Enter 10-15 digits without spaces."
                    continue
                fi
                dup=0
                if [ "${#owners[@]}" -gt 0 ]; then
                    for existing in "${owners[@]}"; do
                        if [ "$existing" = "$num" ]; then dup=1; fi
                    done
                fi
                if [ "$dup" = 1 ]; then
                    warn "This owner number has already been added."
                    continue
                fi
                owners+=("$num")
                log "Owner added: ${GREEN}+${num}${RESET}"
            done
        fi
    fi

    if [ "${#owners[@]}" -gt 0 ]; then
        local joined="" o
        for o in "${owners[@]}"; do joined="${joined:+$joined,}\"${o}\""; done
        OWNERS_ARRAY="[${joined}]"
        log "Total owners configured: ${GREEN}${#owners[@]}${RESET}"
    else
        info "No owners added. Defaulting to an empty list."
    fi
    echo ""
}

prompt_metadata() {
    header "Bot Metadata Setup" "Customize bot branding. Press Enter to use the default values."
    ask_value WATERMARK "Bot name" "𝙇͢𝙞𝙤𝙧𝙖" "" LIORA_WATERMARK
    ask_value AUTHOR "Author name" "𝙉͢𝙖𝙧𝙪𝙮𝙖 𝙄͢𝙯𝙪𝙢𝙞" "" LIORA_AUTHOR
    ask_value STICKPACK "Sticker pack name" "𝙇͢𝙞𝙤𝙧𝙖" "" LIORA_STICKPACK
    ask_value STICKAUTH "Sticker author" "© 𝙉͢𝙖𝙧𝙪𝙮𝙖 𝙄͢𝙯𝙪𝙢𝙞" "" LIORA_STICKAUTH
    ask_value THUMBNAIL_URL "Bot thumbnail URL" "https://files.catbox.moe/0zhmpq.jpg" "" LIORA_THUMBNAIL_URL
    log "Metadata configuration completed."
    echo ""
}

prompt_behavior() {
    header "Bot Behavior Settings" "Configure how the bot responds to users."
    say "${BOLD}${WHITE}Self Mode${RESET}"
    say "  ${GREEN}Enabled${RESET}  ${ARROW} Only configured owners can use the bot"
    say "  ${YELLOW}Disabled${RESET} ${ARROW} Anyone can use the bot"
    echo ""
    local self=0
    ask_yes_no self "Enable self mode (owner only)?" N LIORA_SELF_MODE
    if [ "$self" = 1 ]; then
        SELF_MODE="true"
        log "Self mode: ${GREEN}Enabled${RESET} ${DIM}(owner only)${RESET}"
    else
        SELF_MODE="false"
        log "Self mode: ${YELLOW}Disabled${RESET} ${DIM}(public)${RESET}"
    fi
    echo ""
}

prompt_logger() {
    header "Logger Configuration" "Control how much information the bot records."
    local yn=0
    say "${BOLD}${WHITE}Bot Log Level${RESET}"
    ask_choice LOG_LEVEL "Select log level" 4 LIORA_LOG_LEVEL silent fatal error info debug trace
    log "Bot log level: ${CYAN}${LOG_LEVEL}${RESET}"
    echo ""
    say "${BOLD}${WHITE}Baileys Log Level${RESET}"
    ask_choice BAILEYS_LOG "Select Baileys log level" 1 LIORA_BAILEYS_LOG silent fatal error info debug trace
    log "Baileys log level: ${CYAN}${BAILEYS_LOG}${RESET}"
    echo ""

    ask_yes_no yn "Pretty print logs?" Y LIORA_LOG_PRETTY
    if [ "$yn" = 1 ]; then LOG_PRETTY="true"; else LOG_PRETTY="false"; fi
    ask_yes_no yn "Colorize logs?" Y LIORA_LOG_COLORIZE
    if [ "$yn" = 1 ]; then LOG_COLORIZE="true"; else LOG_COLORIZE="false"; fi

    ask_value LOG_TIME "Time format" "HH:MM" validate_time_format LIORA_LOG_TIME "Invalid time format."
    ask_value LOG_IGNORE "Ignore fields" "pid,hostname" "" LIORA_LOG_IGNORE
    log "Logger configuration completed."
    echo ""
}

prompt_timezone() {
    header "Timezone" "Used by the service so logs and schedules follow your local time."
    local detected
    detected="$(detect_timezone)"
    ask_value TZ_VALUE "Timezone (IANA name)" "$detected" validate_timezone LIORA_TZ "Invalid timezone name."
    log "Timezone: ${CYAN}${TZ_VALUE}${RESET}"
    echo ""
}

create_env() {
    info "Creating environment configuration file..."
    if [ ! -d "$WORK_DIR" ]; then die "Work directory not found: ${WORK_DIR}"; fi

    local env_file="${WORK_DIR}/.env" tmp
    tmp="$(mktemp "${WORK_DIR}/.env.XXXXXX")" || die "Failed to create temporary environment file."

    {
        printf 'OWNERS=%s\n' "$(quote_env_value "$OWNERS_ARRAY")"
        printf 'PAIRING_NUMBER=%s\n' "$(quote_env_value "$PAIRING_NUM")"
        printf 'PAIRING_CODE=%s\n' "$(quote_env_value "$PAIRING_CODE")"
        printf 'WATERMARK=%s\n' "$(quote_env_value "$WATERMARK")"
        printf 'AUTHOR=%s\n' "$(quote_env_value "$AUTHOR")"
        printf 'STICKPACK=%s\n' "$(quote_env_value "$STICKPACK")"
        printf 'STICKAUTH=%s\n' "$(quote_env_value "$STICKAUTH")"
        printf 'THUMBNAIL_URL=%s\n' "$(quote_env_value "$THUMBNAIL_URL")"
        printf 'SELF=%s\n' "$(quote_env_value "$SELF_MODE")"
        printf 'LOG_LEVEL=%s\n' "$(quote_env_value "$LOG_LEVEL")"
        printf 'LOG_PRETTY=%s\n' "$(quote_env_value "$LOG_PRETTY")"
        printf 'LOG_COLORIZE=%s\n' "$(quote_env_value "$LOG_COLORIZE")"
        printf 'LOG_TIME_FORMAT=%s\n' "$(quote_env_value "$LOG_TIME")"
        printf 'LOG_IGNORE=%s\n' "$(quote_env_value "$LOG_IGNORE")"
        printf 'BAILEYS_LOG_LEVEL=%s\n' "$(quote_env_value "$BAILEYS_LOG")"
    } >"$tmp"

    if [ ! -s "$tmp" ]; then
        rm -f "$tmp"
        die "Failed to write environment configuration."
    fi

    chmod 600 "$tmp"
    mv -f "$tmp" "$env_file" || {
        rm -f "$tmp"
        die "Failed to create environment configuration file."
    }

    log "Configuration file created: ${DIM}${env_file}${RESET}"
    log "Environment file permissions: ${GREEN}600${RESET}"
}

configure_bot() {
    prompt_reuse_env
    if [ "$ENV_REUSED" != 1 ]; then
        prompt_pairing
        prompt_owners
        prompt_metadata
        prompt_behavior
        prompt_logger
    fi
    prompt_timezone
    if [ "$ENV_REUSED" != 1 ]; then create_env; fi
}
