package io.github.opsord.architecture_evaluator_backend.modules.config;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class DesktopTokenFilterTest {

    private static final String VALID_TOKEN = "test-desktop-session-token-123456";

    @Test
    void constructorRejectsBlankToken() {
        assertThatThrownBy(() -> new DesktopTokenFilter(""))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ARCHEV_DESKTOP_TOKEN");
    }

    @Test
    void rejectsApiRequestWithoutToken() throws Exception {
        DesktopTokenFilter filter = new DesktopTokenFilter(VALID_TOKEN);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/orchestrator/analyze-github");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(401);
        verify(chain, never()).doFilter(request, response);
    }

    @Test
    void rejectsApiRequestWithWrongToken() throws Exception {
        DesktopTokenFilter filter = new DesktopTokenFilter(VALID_TOKEN);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/orchestrator/analyze-upload");
        request.addHeader(DesktopTokenFilter.TOKEN_HEADER, "wrong-token");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(401);
        verify(chain, never()).doFilter(request, response);
    }

    @Test
    void allowsApiRequestWithValidToken() throws Exception {
        DesktopTokenFilter filter = new DesktopTokenFilter(VALID_TOKEN);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/orchestrator/analyze-github");
        request.addHeader(DesktopTokenFilter.TOKEN_HEADER, VALID_TOKEN);
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(200);
        verify(chain).doFilter(request, response);
    }

    @Test
    void skipsActuatorHealthAndCorsPreflight() throws Exception {
        DesktopTokenFilter filter = new DesktopTokenFilter(VALID_TOKEN);
        FilterChain chain = mock(FilterChain.class);

        MockHttpServletRequest healthReq = new MockHttpServletRequest("GET", "/actuator/health");
        MockHttpServletResponse healthRes = new MockHttpServletResponse();
        filter.doFilter(healthReq, healthRes, chain);
        verify(chain).doFilter(healthReq, healthRes);

        MockHttpServletRequest optionsReq = new MockHttpServletRequest("OPTIONS", "/api/orchestrator/analyze-github");
        MockHttpServletResponse optionsRes = new MockHttpServletResponse();
        filter.doFilter(optionsReq, optionsRes, chain);
        verify(chain).doFilter(optionsReq, optionsRes);
    }
}
