
#!/bin/bash
# Version Management

get_versions() {
    git ls-remote --tags --refs "$REPO_URL" 2>/dev/null |
        awk -F/ '
            {
                tag = $NF
                if (tag ~ /^v?[0-9]+\.[0-9]+\.[0-9]+$/) {
                    print tag
                }
            }
        ' |
        sort -Vr
}

get_latest() {
    get_versions | head -n 1
}

validate_sha() {
    [[ "$1" =~ ^[a-fA-F0-9]{7,40}$ ]]
}

prompt_commit_sha() {
    echo ""
    echo -e "${BOLD}${WHITE}Commit SHA Input${RESET}"
    echo -e "${GRAY}────────────────────────────────────────────────────────────────────────────${RESET}"
    echo -e "${DIM}Enter a commit SHA (7-40 hexadecimal characters).${RESET}"
    echo -e "${DIM}Example: 3ccfb25 or 3ccfb2516895da454790fa6384bfa7d1989d04f3${RESET}"
    echo -e "${GRAY}────────────────────────────────────────────────────────────────────────────${RESET}"
    echo ""

    while true; do
        read -r -p "Commit SHA: " sha </dev/tty

        if validate_sha "$sha"; then
            export SELECTED_VERSION="$sha"
            log "Selected: ${MAGENTA}${sha}${RESET}"
            break
        fi

        error "Invalid SHA format. Use 7-40 hexadecimal characters."
    done
}

select_version() {
    echo ""
    echo -e "${BOLD}${CYAN} ✦ Version Selection ✦ ${RESET}"
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"
    echo -e "${DIM}Choose which version of Liora Bot you want to install.${RESET}"
    echo -e "${DIM}Stable releases are recommended for production use.${RESET}"
    echo ""

    local versions=()
    mapfile -t versions < <(get_versions)

    local latest="${versions[0]:-}"

    if (( ${#versions[@]} == 0 )); then
        warn "No stable releases found."

        echo ""
        echo -e "  ${GREEN}1${RESET}) ${WHITE}Development Branch${RESET} ${GRAY}(main)${RESET}"
        echo -e "     ${DIM}Latest features, may be unstable.${RESET}"
        echo ""
        echo -e "  ${GREEN}2${RESET}) ${WHITE}Specific Commit${RESET}"
        echo -e "     ${DIM}Enter a specific commit SHA.${RESET}"
        echo ""
    else
        echo -e "  ${GREEN}1${RESET}) ${WHITE}Latest Stable${RESET} ${YELLOW}(${latest})${RESET} ${MAGENTA}★ Recommended${RESET}"
        echo -e "     ${DIM}Latest available stable release.${RESET}"
        echo ""
        echo -e "  ${GREEN}2${RESET}) ${WHITE}Development Branch${RESET} ${GRAY}(main)${RESET}"
        echo -e "     ${DIM}Latest features, may be unstable.${RESET}"
        echo ""
        echo -e "  ${GREEN}3${RESET}) ${WHITE}Specific Version${RESET}"
        echo -e "     ${DIM}Choose from available releases.${RESET}"
        echo ""
        echo -e "  ${GREEN}4${RESET}) ${WHITE}Specific Commit${RESET}"
        echo -e "     ${DIM}Enter a specific commit SHA.${RESET}"
        echo ""
    fi

    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"

    while true; do
        read -r -p "Select option: " choice </dev/tty

        case "$choice" in
            1)
                if (( ${#versions[@]} == 0 )); then
                    SELECTED_VERSION="main"
                else
                    SELECTED_VERSION="$latest"
                fi

                export SELECTED_VERSION
                log "Selected: ${MAGENTA}${SELECTED_VERSION}${RESET}"
                break
                ;;

            2)
                if (( ${#versions[@]} == 0 )); then
                    prompt_commit_sha
                else
                    SELECTED_VERSION="main"
                    export SELECTED_VERSION
                    log "Selected: ${MAGENTA}main${RESET} ${DIM}(development)${RESET}"
                fi
                break
                ;;

            3)
                if (( ${#versions[@]} == 0 )); then
                    error "Invalid option."
                    continue
                fi

                echo ""
                echo -e "${BOLD}${WHITE}Available Versions${RESET}"
                echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"

                for i in "${!versions[@]}"; do
                    echo -e "  ${GREEN}$((i + 1))${RESET}) ${CYAN}${versions[$i]}${RESET}"
                done

                echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"
                echo ""

                while true; do
                    read -r -p "Select version [1-${#versions[@]}]: " ver_choice </dev/tty

                    if [[ "$ver_choice" =~ ^[0-9]+$ ]] &&
                        (( ver_choice >= 1 && ver_choice <= ${#versions[@]} )); then

                        SELECTED_VERSION="${versions[$((ver_choice - 1))]}"
                        export SELECTED_VERSION

                        log "Selected: ${MAGENTA}${SELECTED_VERSION}${RESET}"
                        break 2
                    fi

                    error "Invalid selection."
                done
                ;;

            4)
                if (( ${#versions[@]} == 0 )); then
                    error "Invalid option."
                    continue
                fi

                prompt_commit_sha
                break
                ;;

            *)
                error "Invalid option. Please choose a valid option."
                ;;
        esac
    done

    echo ""
}

check_install_runtime() {
    info "Checking installation runtime..."

    local NODE_BIN
    local YARN_BIN
    local NODE_VERSION
    local YARN_VERSION

    NODE_BIN="$(command -v node 2>/dev/null || true)"
    YARN_BIN="$(command -v yarn 2>/dev/null || true)"

    if [[ -z "$NODE_BIN" || ! -x "$NODE_BIN" ]]; then
        error "Node.js is not installed or not available in PATH."
        exit 1
    fi

    if [[ -z "$YARN_BIN" || ! -x "$YARN_BIN" ]]; then
        error "Yarn is not installed or not available in PATH."
        exit 1
    fi

    NODE_VERSION="$("$NODE_BIN" --version)" || {
        error "Unable to execute Node.js."
        exit 1
    }

    YARN_VERSION="$("$YARN_BIN" --version)" || {
        error "Unable to execute Yarn."
        exit 1
    }

    if [[ ! "$YARN_VERSION" =~ ^1\. ]]; then
        error "Yarn Classic 1.x is required. Found: ${YARN_VERSION}"
        exit 1
    fi

    export NODE_BIN
    export YARN_BIN

    log "Node.js: ${CYAN}${NODE_VERSION}${RESET}"
    log "Yarn: ${CYAN}v${YARN_VERSION}${RESET}"
}

clone_and_install() {
    echo ""
    echo -e "${BOLD}${CYAN} ✦ Repository Installation ✦ ${RESET}"
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"
    echo -e "${DIM}Clone repository and install required packages.${RESET}"
    echo ""

    check_install_runtime

    info "Cloning Liora Bot repository..."
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"

    if [[ -d "$WORK_DIR" ]]; then
        warn "Installation directory already exists."

        systemctl stop "$SERVICE_NAME" 2>/dev/null || true

        local backup_path="${WORK_DIR}.backup.$(date +%Y%m%d_%H%M%S)"

        mv "$WORK_DIR" "$backup_path" || {
            error "Failed to back up previous installation."
            exit 1
        }

        log "Previous installation backed up to: ${DIM}${backup_path}${RESET}"
    fi

    git clone "$REPO_URL" "$WORK_DIR" || {
        error "Failed to clone repository."
        exit 1
    }

    cd "$WORK_DIR" || {
        error "Failed to enter working directory."
        exit 1
    }

    case "$SELECTED_VERSION" in
        main)
            info "Checking out main branch..."

            git checkout main || {
                error "Failed to checkout main branch."
                exit 1
            }
            ;;

        *)
            if validate_sha "$SELECTED_VERSION"; then
                info "Checking out commit: ${YELLOW}${SELECTED_VERSION}${RESET}"

                git checkout --detach "$SELECTED_VERSION" || {
                    error "Failed to checkout commit."
                    exit 1
                }
            else
                info "Checking out version: ${YELLOW}${SELECTED_VERSION}${RESET}"

                git checkout --detach "$SELECTED_VERSION" || {
                    error "Failed to checkout version."
                    exit 1
                }
            fi
            ;;
    esac

    echo "$SELECTED_VERSION" > "$WORK_DIR/.current_version"

    log "Repository cloned successfully."
    echo ""

    if [[ ! -f "$WORK_DIR/package.json" ]]; then
        error "package.json not found."
        exit 1
    fi

    if [[ ! -f "$WORK_DIR/yarn.lock" ]]; then
        error "yarn.lock not found. Cannot perform a frozen installation."
        exit 1
    fi

    info "Installing Node.js packages..."
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"

    if ! "$YARN_BIN" install --frozen-lockfile --non-interactive; then
        error "Failed to install Node.js packages."
        exit 1
    fi

    log "Node.js packages installed successfully."
    echo ""
}
