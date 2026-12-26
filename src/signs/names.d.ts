export type Sign = {
    name: string;
    name2?: string;
    block?: string | number;
    arrow?: 'left' | 'right';
    outer?: 'left' | 'right';
    suffixDirection?: string;
    district?: string | number;
    range?: {
        from: string | number;
        to: string | number;
    };
};
export declare function outerRight(sign: Sign): boolean;
declare const cities: {
    'san-francisco': string[];
    'new-york': string[];
    'los-angeles': string[];
    london: string[];
    'new-orleans': string[];
    korea: string[];
    paris: string[];
    berlin: string[];
    tokyo: string[];
    'hong-kong': string[];
    waikiki: string[];
    chicago: string[];
};
export type StyleId = keyof typeof cities;
export type Location = {
    city?: string;
    country?: string;
    lat?: number;
    lon?: number;
};
export declare function styleFor({ city, country, lat, lon }: Location): StyleId | undefined;
export declare function abbreviate(style: StyleId, input: string): {
    name: string;
    prefix: string;
    suffix: string;
};
export declare const frenchNames: Map<string, {
    name: string;
    source: string;
}>;
export {};
