package io.github.opsord.architecture_evaluator_backend.modules.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Validates the per-session desktop token on /api/** requests when running
 * under the "desktop" Spring profile. Prevents unauthorized local processes
 * or simple CSRF requests from calling the loopback backend.
 */
@Component
@Profile("desktop")
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class DesktopTokenFilter extends OncePerRequestFilter {

    public static final String TOKEN_HEADER = "X-Archev-Token";

    private final byte[] expectedTokenBytes;

    public DesktopTokenFilter(@Value("${archev.desktop.token:}") String expectedToken) {
        if (expectedToken == null || expectedToken.isBlank()) {
            throw new IllegalStateException(
                    "ARCHEV_DESKTOP_TOKEN (archev.desktop.token) must be configured when running with the 'desktop' profile."
            );
        }
        this.expectedTokenBytes = expectedToken.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        return path == null || !path.startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String providedToken = request.getHeader(TOKEN_HEADER);
        if (providedToken == null || !isTokenValid(providedToken)) {
            response.sendError(HttpStatus.UNAUTHORIZED.value(), "Invalid or missing desktop session token.");
            return;
        }
        filterChain.doFilter(request, response);
    }

    private boolean isTokenValid(String providedToken) {
        byte[] providedBytes = providedToken.getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expectedTokenBytes, providedBytes);
    }
}
