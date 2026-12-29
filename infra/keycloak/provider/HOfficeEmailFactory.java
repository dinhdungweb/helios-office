package vn.helios.office;

import java.util.Collection;
import java.util.HashMap;
import org.keycloak.email.EmailException;
import org.keycloak.email.EmailTemplateProvider;
import org.keycloak.email.freemarker.FreeMarkerEmailTemplateProvider;
import org.keycloak.email.freemarker.FreeMarkerEmailTemplateProviderFactory;
import org.keycloak.models.Constants;
import org.keycloak.models.KeycloakSession;

/** Select the invitation template without changing token generation or user attributes. */
public final class HOfficeEmailFactory extends FreeMarkerEmailTemplateProviderFactory {
    @Override
    public String getId() {
        return "hoffice";
    }

    @Override
    public EmailTemplateProvider create(KeycloakSession session) {
        return new FreeMarkerEmailTemplateProvider(session) {
            @Override
            public void sendExecuteActions(String link, long minutes) throws EmailException {
                var request = session.getContext().getHttpRequest();
                if (request == null || !"hoffice".equals(realm.getEmailTheme())
                        || !"activation".equals(request.getHttpHeaders().getHeaderString("X-Helios-Mail-Purpose"))
                        || !(attributes.get(Constants.TEMPLATE_ATTR_REQUIRED_ACTIONS) instanceof Collection<?> actions)
                        || actions.size() != 1 || !actions.contains("UPDATE_PASSWORD")) {
                    super.sendExecuteActions(link, minutes);
                    return;
                }
                var login = System.getenv("HOFFICE_EMAIL_LOGIN_URL");
                if (login == null || !login.startsWith("https://")) {
                    throw new EmailException("Configure HOFFICE_EMAIL_LOGIN_URL with the public HTTPS login URL");
                }
                var data = new HashMap<>(attributes);
                addLinkInfoIntoAttributes(link, minutes, data);
                data.put("loginUrl", login);
                send("activationSubject", "activation.ftl", data);
            }
        };
    }
}
