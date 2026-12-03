package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "country_market_map")
@Getter @Setter @NoArgsConstructor
public class CountryMarket {

    @Id
    @Column(name = "country_code", length = 2)
    private String countryCode;

    @Column(nullable = false, length = 60)
    private String market;
}
