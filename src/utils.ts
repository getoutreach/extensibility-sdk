import runtime from './sdk/RuntimeContext';
import { ContextParam } from './context/host/ContextParam';
import { EventOrigin } from './sdk/logging/EventOrigin';
import { EventType } from './sdk/logging/EventType';
import { LogLevel } from './sdk/logging/LogLevel';
import logger from './sdk/logging/Logger';
import { LocalizedString } from './manifest/store/LocalizedString';
import { Locale } from './sdk/Locale';

import { AllContextKeys } from './context/keys/AllContextKeys';

const HOST_DOMAINS = ['outreach.io', 'outreach-staging.com', 'outreach-dev.com'];

const parseUrl = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch (e) {
    return null;
  }
};

export class utils {
  /**
   * Tokenize url by replacing all token placeholders with matching context params.
   *
   * @memberof utils
   */
  public static tokenizeUrl = (
    url: string,
    params: ContextParam[]
  ): {
    url: string;
    params: ContextParam[];
  } => {
    const tokenizer = /{(.*?)}/g;
    let token = tokenizer.exec(url);
    while (token) {
      if (!token) {
        break;
      }
      const key = token[1];
      const tokenParam = params.find((p) => p.key.toString() === key);

      if (tokenParam && tokenParam.value) {
        url = url.replace(`{${key}}`, tokenParam.value);
        params = params.filter((p) => p !== tokenParam);
      }

      token = tokenizer.exec(url);
    }

    return {
      url,
      params,
    };
  };

  /**
   * Parameterize url by appending context params to the url parameters.
   *
   * @static
   * @memberof utils
   */
  public static parameterizeUrl = (url: string, params: ContextParam[]): string => {
    const hostUrl = new URL(url);

    const hostParams = new URLSearchParams(hostUrl.searchParams);
    params.forEach((param) => hostParams.append(param.key, param.value ?? ''));
    const hostParamsString = hostParams.toString().replace('=&', '&');

    return `${utils.getUrlDomain(hostUrl)}${hostUrl.pathname}?${hostParamsString}${hostUrl.hash}`;
  };

  public static getUrlDomain = (url: URL): string => {
    let originHost = `${url.protocol}//${url.hostname}`;

    if (url.port && url.port !== '443') {
      originHost += `:${url.port}`;
    }

    return originHost;
  };

  public static validHostOrigin = (origin: string): boolean => {
    if (!origin) {
      return false;
    }
    const url = parseUrl(origin);
    const valid =
      url?.protocol === 'https:' &&
      HOST_DOMAINS.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`));

    if (!valid) {
      logger.current.log({
        origin: EventOrigin.ADDON,
        type: EventType.INTERNAL,
        level: LogLevel.Trace,
        message: '[CXT][AddonSdk]::validHostOrigin - invalid origin',
        context: [],
      });
      return false;
    }

    return true;
  };

  public static validConnectOrigin = (origin: string): boolean => {
    // sandboxed frames and custom-scheme redirect uris all share the opaque "null" origin
    if (!origin || origin === 'null') {
      return false;
    }

    if (!runtime.application) {
      return false;
    }

    if (!runtime.application.api) {
      logger.current.log({
        origin: EventOrigin.ADDON,
        type: EventType.INTERNAL,
        level: LogLevel.Trace,
        message: '[CXT][AddonSdk]::connectOrigin - no manifest api',
        context: [],
      });
      return false;
    }

    if (origin === window.location.origin) {
      return true;
    }

    return !!runtime.application.api.redirectUris?.some((uri) => parseUrl(uri)?.origin === origin);
  };

  public static objectValues = (data: any) => {
    return Object.keys(data).map((key) => data[key]);
  };

  public static urlValidation = (url: string): boolean => {
    if (!url) {
      return false;
    }

    try {
      const validatedUrl = new URL(url).toString();
      if (validatedUrl === url) {
        return true;
      }

      if (validatedUrl.endsWith('/')) {
        const trimmedUrl = validatedUrl.substring(0, validatedUrl.length - 1);
        if (trimmedUrl === url) {
          return true;
        }
      }

      return false;
    } catch (e) {
      return false;
    }
  };

  public static emailValidation = (email: string): boolean => {
    if (!email) {
      return false;
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  public static hostUrlValidation = (hostUrl: string, context: AllContextKeys[]): boolean => {
    const contextParams: ContextParam[] = [];
    context.forEach((key) => contextParams.push({ key, value: 'marker' }));

    try {
      const { url } = utils.tokenizeUrl(hostUrl, contextParams);
      const validatedUrl = new URL(url);
      return validatedUrl.toString() === url;
    } catch (e) {
      return false;
    }
  };

  public static getLocalizedString = (string: LocalizedString, locale: Locale) => {
    const english = string['en-US'] ?? string.en;
    switch (locale) {
      case Locale.ENGLISH:
      case Locale.ENGLISH_US:
        return english;
      case Locale.FRENCH:
        return string['fr-FR'] ?? english;
      case Locale.GERMAN:
        return string['de-DE'] ?? english;
      case Locale.SPANISH:
        return string['es-LA'] ?? english;
      default:
        return english;
    }
  };
}

export const hasAppIdProperty = (props: any): props is { appId: string } => {
  return Object.prototype.hasOwnProperty.call(props, 'appId') && typeof props.appId === 'string';
};
