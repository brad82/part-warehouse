use std::fmt;
use std::str::FromStr;

/// A storage location ID like `LOC-0001`: `LOC-` and at least four digits.
/// Never looks like a part code, so a scan can be either.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocationCode(String);

#[derive(Debug, thiserror::Error)]
#[error("no location ID in input")]
pub struct NoLocationCode;

impl LocationCode {
    /// An ID read back from the database, which only holds valid ones.
    pub(super) fn from_db(id: String) -> Self {
        Self(id)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// Pulls a location ID out of scanned text: a bare ID (`loc-0001`) or any
/// text containing one, e.g. a URL ending `/locations/LOC-0001`.
impl FromStr for LocationCode {
    type Err = NoLocationCode;

    fn from_str(text: &str) -> Result<Self, NoLocationCode> {
        let upper = text.trim().to_ascii_uppercase();
        let mut rest = upper.as_str();
        while let Some(at) = rest.find("LOC-") {
            let digits = rest[at + 4..]
                .bytes()
                .take_while(u8::is_ascii_digit)
                .count();
            if digits >= 4 {
                return Ok(Self(rest[at..at + 4 + digits].to_owned()));
            }
            rest = &rest[at + 4..];
        }
        Err(NoLocationCode)
    }
}

impl fmt::Display for LocationCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// A place parts are kept: a box, drawer or shelf bin.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Location {
    pub id: LocationCode,
    pub name: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scan(s: &str) -> Option<String> {
        s.parse::<LocationCode>().ok().map(|c| c.to_string())
    }

    #[test]
    fn parses_bare_ids_scans_and_urls() {
        assert_eq!(scan("LOC-0001").as_deref(), Some("LOC-0001"));
        assert_eq!(scan(" loc-0042\r\n").as_deref(), Some("LOC-0042"));
        assert_eq!(scan("http://x/locations/LOC-12345").as_deref(), Some("LOC-12345"));
        assert_eq!(scan("LOC-1 LOC-0002").as_deref(), Some("LOC-0002"));
    }

    #[test]
    fn rejects_text_without_an_id() {
        assert_eq!(scan("LOC-12"), None);
        assert_eq!(scan("A01-001-001"), None);
        assert_eq!(scan("LOCATION"), None);
    }
}
